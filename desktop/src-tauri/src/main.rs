// Column TXT Viewer & Editor: desktop (Microsoft Store) version.
// The page is the same app as the regular build. Everything the regular build's local Python helper did
// (Windows Open/Save dialogs, saving in place, recent files, last session, files opened from Explorer,
// Windows "Open with") is answered here instead: a small script in the page routes its /api/ requests
// to the `api` command below, so the page code is unchanged.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Value};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

const RECENT_MAX: usize = 15;
const TEXT_EXTS: &[&str] = &[
    "txt", "text", "md", "markdown", "log", "csv", "tsv", "json", "jsonl", "xml", "yaml", "yml", "ini", "cfg",
    "conf", "config", "toml", "env", "properties", "tex", "bib", "srt", "vtt", "sub", "nfo", "diz", "asc", "rst",
    "adoc", "org", "gitignore", "gitattributes", "editorconfig", "lst", "out", "err", "diff", "patch",
];

#[derive(Default)]
struct AppState {
    pending: Mutex<Vec<(String, PathBuf)>>, // files from Explorer / drag and drop, waiting for the page
    allowed: Mutex<HashSet<String>>,        // files the person picked or opened: only these may be saved
}
static COUNTER: AtomicU64 = AtomicU64::new(0);

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}
fn key(p: &Path) -> String {
    let s = p.to_string_lossy().to_string();
    if cfg!(windows) { s.to_lowercase() } else { s }
}
fn same(a: &str, b: &str) -> bool {
    key(Path::new(a)) == key(Path::new(b))
}
fn data_file(app: &AppHandle, name: &str) -> PathBuf {
    let dir = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir());
    let _ = fs::create_dir_all(&dir);
    dir.join(name)
}
fn read_json(path: &Path) -> Value {
    fs::read_to_string(path).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null)
}

// ---------- recent files and last session ----------
fn load_recent(app: &AppHandle) -> Vec<(String, u64)> {
    let v = read_json(&data_file(app, "recent.json"));
    let mut out = vec![];
    for it in v.as_array().cloned().unwrap_or_default() {
        if let Some(p) = it.get("path").and_then(|p| p.as_str()) {
            out.push((p.to_string(), it.get("time").and_then(|t| t.as_u64()).unwrap_or(0)));
        }
    }
    out.truncate(RECENT_MAX);
    out
}
fn store_recent(app: &AppHandle, entries: &[(String, u64)]) {
    let list: Vec<Value> = entries.iter().take(RECENT_MAX).map(|(p, t)| json!({"path": p, "time": t})).collect();
    let _ = fs::write(data_file(app, "recent.json"), Value::Array(list).to_string());
}
fn add_recent(app: &AppHandle, path: &str) {
    let mut entries: Vec<(String, u64)> = load_recent(app).into_iter().filter(|(p, _)| !same(p, path)).collect();
    entries.insert(0, (path.to_string(), now_ms()));
    store_recent(app, &entries);
}
fn load_session(app: &AppHandle) -> (Vec<String>, i64) {
    let v = read_json(&data_file(app, "session.json"));
    let paths = v.get("paths").and_then(|p| p.as_array()).map(|a| {
        a.iter().filter_map(|x| x.as_str().map(String::from)).take(200).collect()
    }).unwrap_or_default();
    (paths, v.get("active").and_then(|a| a.as_i64()).unwrap_or(0))
}

// ---------- replies in the format the page's fetch shim unpacks ----------
fn reply(status: u16, ty: &str, path: Option<&str>, body: Vec<u8>) -> Response {
    let head = json!({"status": status, "type": ty, "path": path}).to_string().into_bytes();
    let mut out = (head.len() as u32).to_le_bytes().to_vec();
    out.extend(head);
    out.extend(body);
    Response::new(out)
}
fn reply_json(status: u16, v: Value) -> Response {
    reply(status, "application/json", None, v.to_string().into_bytes())
}
fn err(status: u16, msg: &str) -> Response {
    reply_json(status, json!({"error": msg}))
}

fn allow(state: &AppState, path: &str) {
    state.allowed.lock().unwrap().insert(key(Path::new(path)));
}
fn is_allowed(state: &AppState, path: &str) -> bool {
    state.allowed.lock().unwrap().contains(&key(Path::new(path)))
}
fn send_file(app: &AppHandle, state: &AppState, path: &Path) -> Response {
    match fs::read(path) {
        Ok(data) => {
            let p = path.to_string_lossy().to_string();
            allow(state, &p);
            add_recent(app, &p);
            reply(200, "application/octet-stream", Some(&p), data)
        }
        Err(e) => err(404, &format!("Could not read the file: {e}")),
    }
}
fn write_file(path: &Path, data: &[u8]) -> std::io::Result<()> {
    // Write a temporary file first and swap it in, so a failed save never leaves a half-written file.
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".saving");
    let tmp = PathBuf::from(tmp);
    fs::write(&tmp, data)?;
    fs::rename(&tmp, path)
}

fn queue_file(app: &AppHandle, path: PathBuf) {
    if !path.is_file() {
        return;
    }
    let token = format!("{:x}{:x}", now_ms(), COUNTER.fetch_add(1, Ordering::Relaxed));
    app.state::<AppState>().pending.lock().unwrap().push((token.clone(), path));
    let _ = app.emit("open-file", token);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
fn queue_args(app: &AppHandle, args: &[String], cwd: &str) {
    for a in args.iter().skip(1) {
        if a.starts_with('-') {
            continue;
        }
        let p = PathBuf::from(a);
        let p = if p.is_absolute() { p } else { Path::new(cwd).join(p) };
        queue_file(app, p);
    }
}

#[tauri::command]
fn pending_tokens(state: State<'_, AppState>) -> Vec<String> {
    state.pending.lock().unwrap().iter().map(|(t, _)| t.clone()).collect()
}

#[cfg(windows)]
fn show_open_with(path: &Path) -> Result<(), String> {
    use std::process::Command;
    let sysdir = PathBuf::from(std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".into())).join("System32");
    let openwith = sysdir.join("OpenWith.exe");
    let res = if openwith.is_file() {
        Command::new(openwith).arg(path).spawn()
    } else {
        Command::new(sysdir.join("rundll32.exe")).arg("shell32.dll,OpenAs_RunDLL").arg(path).spawn()
    };
    res.map(|_| ()).map_err(|e| format!("Windows would not show Open with: {e}"))
}
#[cfg(windows)]
fn show_in_folder(path: &Path) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{}\"", path.display()))
        .spawn().map(|_| ()).map_err(|e| format!("Windows would not open the folder: {e}"))
}
#[cfg(not(windows))]
fn show_in_folder(path: &Path) -> Result<(), String> {
    std::process::Command::new("xdg-open").arg(path.parent().unwrap_or(Path::new("/")))
        .spawn().map(|_| ()).map_err(|e| format!("Could not open the folder: {e}"))
}
#[cfg(not(windows))]
fn show_open_with(_path: &Path) -> Result<(), String> {
    Err("Open with is only available on Windows.".into())
}

#[tauri::command]
async fn api(app: AppHandle, state: State<'_, AppState>, request: Request<'_>) -> Result<Response, String> {
    let target = request.headers().get("x-api").and_then(|v| v.to_str().ok()).unwrap_or("");
    let target = url::form_urlencoded::parse(format!("t={target}").as_bytes())
        .next().map(|(_, v)| v.to_string()).unwrap_or_default();
    let body: Vec<u8> = match request.body() { InvokeBody::Raw(b) => b.clone(), _ => vec![] };
    let (route, query) = target.split_once('?').unwrap_or((target.as_str(), ""));
    let q: HashMap<String, String> = url::form_urlencoded::parse(query.as_bytes()).into_owned().collect();
    let qs = |k: &str| q.get(k).cloned().unwrap_or_default();
    let window = app.get_webview_window("main");
    let text_filter = |d: tauri_plugin_dialog::FileDialogBuilder<tauri::Wry>| {
        d.add_filter("Text files", TEXT_EXTS).add_filter("All files", &["*"])
    };

    Ok(match route {
        "/api/take" => {
            let token = qs("token");
            let found = {
                let mut p = state.pending.lock().unwrap();
                p.iter().position(|(t, _)| *t == token).map(|i| p.remove(i).1)
            };
            match found {
                Some(path) => send_file(&app, &state, &path),
                None => err(404, "This file link has already been used."),
            }
        }
        "/api/recent" => {
            let files: Vec<Value> = load_recent(&app).into_iter().map(|(p, t)| {
                let pb = PathBuf::from(&p);
                json!({"path": p, "name": pb.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
                       "folder": pb.parent().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(),
                       "exists": pb.is_file(), "time": t})
            }).collect();
            reply_json(200, json!({"files": files}))
        }
        "/api/recent/remove" => {
            let p = qs("path");
            let entries: Vec<(String, u64)> = if p.is_empty() { vec![] } else {
                load_recent(&app).into_iter().filter(|(x, _)| !same(x, &p)).collect()
            };
            store_recent(&app, &entries);
            reply_json(200, json!({"ok": true}))
        }
        "/api/locate" => reply_json(200, json!({"folder": ""})), // dropped files arrive with their path here
        "/api/session" => {
            let (paths, active) = load_session(&app);
            let files: Vec<Value> = paths.iter().map(|p| {
                let pb = PathBuf::from(p);
                json!({"path": p, "name": pb.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default(), "exists": pb.is_file()})
            }).collect();
            reply_json(200, json!({"paths": paths, "active": active, "files": files}))
        }
        "/api/session/set" => {
            let data: Value = serde_json::from_slice(&body).unwrap_or(Value::Null);
            let paths: Vec<String> = data.get("paths").and_then(|p| p.as_array()).map(|a| {
                a.iter().filter_map(|x| x.as_str()).filter(|p| is_allowed(&state, p)).take(200).map(String::from).collect()
            }).unwrap_or_default();
            if !paths.is_empty() {
                let active = data.get("active").and_then(|a| a.as_i64()).filter(|a| *a >= 0 && (*a as usize) < paths.len()).unwrap_or(0);
                let _ = fs::write(data_file(&app, "session.json"), json!({"paths": paths, "active": active}).to_string());
            }
            reply_json(200, json!({"ok": true, "stored": paths.len()}))
        }
        "/api/openrecent" => {
            let want = qs("path");
            let known: Vec<String> = load_recent(&app).into_iter().map(|(p, _)| p).chain(load_session(&app).0).collect();
            match known.into_iter().find(|p| !want.is_empty() && same(p, &want)) {
                None => err(403, "That file is not in the recent files list."),
                Some(p) if !Path::new(&p).is_file() => err(404, "File not found (it may have been moved or deleted)."),
                Some(p) => send_file(&app, &state, Path::new(&p)),
            }
        }
        "/api/openfolder" | "/api/rename" => {
            let want = qs("path");
            let known = is_allowed(&state, &want) || load_recent(&app).iter().any(|(p, _)| same(p, &want))
                || load_session(&app).0.iter().any(|p| same(p, &want));
            if want.is_empty() || !known {
                err(403, "That file was not opened through the app.")
            } else if !Path::new(&want).is_file() {
                err(404, "File not found (it may have been moved or deleted).")
            } else if route == "/api/openfolder" {
                match show_in_folder(Path::new(&want)) {
                    Ok(()) => reply_json(200, json!({"ok": true})),
                    Err(e) => err(500, &e),
                }
            } else {
                let name = qs("name").trim().to_string();
                let bad = name.is_empty() || name.chars().any(|c| "\\/:*?\"<>|".contains(c) || (c as u32) < 32)
                    || name.chars().all(|c| c == '.') || name.ends_with('.') || name.ends_with(' ');
                let target = Path::new(&want).parent().map(|d| d.join(&name)).unwrap_or_else(|| PathBuf::from(&name));
                let ts = target.to_string_lossy().to_string();
                if bad {
                    err(400, "That name can't be used for a file.")
                } else if target.exists() && !same(&ts, &want) {
                    err(409, &format!("A file named {name} is already in that folder."))
                } else {
                    match fs::rename(&want, &target) {
                        Err(e) => err(500, &format!("Could not rename: {e}")),
                        Ok(()) => {
                            allow(&state, &ts);
                            let entries: Vec<(String, u64)> = load_recent(&app).into_iter()
                                .map(|(p, t)| if same(&p, &want) { (ts.clone(), t) } else { (p, t) }).collect();
                            store_recent(&app, &entries);
                            let (paths, active) = load_session(&app);
                            if paths.iter().any(|p| same(p, &want)) {
                                let paths: Vec<String> = paths.into_iter().map(|p| if same(&p, &want) { ts.clone() } else { p }).collect();
                                let _ = fs::write(data_file(&app, "session.json"), json!({"paths": paths, "active": active}).to_string());
                            }
                            reply_json(200, json!({"path": ts, "name": name}))
                        }
                    }
                }
            }
        }
        "/api/stat" => {
            let want = qs("path");
            let known = is_allowed(&state, &want) || load_recent(&app).iter().any(|(p, _)| same(p, &want))
                || load_session(&app).0.iter().any(|p| same(p, &want));
            if want.is_empty() || !known {
                err(403, "That file was not opened through the app.")
            } else {
                match fs::metadata(&want) {
                    Ok(m) if m.is_file() => {
                        let mtime = m.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis() as u64).unwrap_or(0);
                        reply_json(200, json!({"exists": true, "mtime": mtime, "size": m.len()}))
                    }
                    _ => reply_json(200, json!({"exists": false})),
                }
            }
        }
        "/api/reload" => {
            let want = qs("path");
            let known = is_allowed(&state, &want) || load_recent(&app).iter().any(|(p, _)| same(p, &want))
                || load_session(&app).0.iter().any(|p| same(p, &want));
            if want.is_empty() || !known {
                err(403, "That file was not opened through the app.")
            } else if !Path::new(&want).is_file() {
                err(404, "File not found (it may have been moved or deleted).")
            } else {
                match fs::read(&want) {
                    Ok(data) => { allow(&state, &want); reply(200, "application/octet-stream", Some(&want), data) }
                    Err(e) => err(500, &format!("Could not read the file: {e}")),
                }
            }
        }
        "/api/openwith" => {
            let want = qs("path");
            if want.is_empty() {
                err(404, "Save this file first: Open with needs to know where it is.")
            } else if !is_allowed(&state, &want) && !load_recent(&app).iter().any(|(p, _)| same(p, &want)) {
                err(403, "That file was not opened through the app.")
            } else if !Path::new(&want).is_file() {
                err(404, "File not found (it may have been moved or deleted).")
            } else {
                match show_open_with(Path::new(&want)) {
                    Ok(()) => reply_json(200, json!({"ok": true, "path": want})),
                    Err(e) => err(500, &e),
                }
            }
        }
        "/api/open" => {
            let mut d = text_filter(app.dialog().file().set_title("Open TXT file"));
            if let Some(w) = &window { d = d.set_parent(w); }
            match d.blocking_pick_file().and_then(|f| f.into_path().ok()) {
                None => reply_json(200, json!({"cancelled": true})),
                Some(p) => send_file(&app, &state, &p),
            }
        }
        "/api/save" => {
            let p = qs("path");
            if !is_allowed(&state, &p) {
                err(403, "Choose the file with Save as first.")
            } else {
                match write_file(Path::new(&p), &body) {
                    Ok(()) => reply_json(200, json!({"path": p, "name": Path::new(&p).file_name().map(|n| n.to_string_lossy().to_string()), "size": body.len()})),
                    Err(e) => err(500, &format!("Could not save: {e}")),
                }
            }
        }
        "/api/saveas" => {
            let name = qs("name");
            let name = Path::new(&name).file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "untitled.txt".into());
            let mut d = text_filter(app.dialog().file().set_title("Save TXT file").set_file_name(&name));
            let dir = qs("dir");
            if !dir.is_empty() && Path::new(&dir).is_dir() { d = d.set_directory(&dir); }
            if let Some(w) = &window { d = d.set_parent(w); }
            match d.blocking_save_file().and_then(|f| f.into_path().ok()) {
                None => reply_json(200, json!({"cancelled": true})),
                Some(p) => match write_file(&p, &body) {
                    Ok(()) => {
                        let ps = p.to_string_lossy().to_string();
                        allow(&state, &ps);
                        add_recent(&app, &ps);
                        reply_json(200, json!({"path": ps, "name": p.file_name().map(|n| n.to_string_lossy().to_string()), "size": body.len()}))
                    }
                    Err(e) => err(500, &format!("Could not save: {e}")),
                },
            }
        }
        _ => err(404, "not found"),
    })
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            // A second start (double-clicking another file in Explorer) hands its files to the open window.
            queue_args(app, &args, &cwd);
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(AppState::default())
        .setup(|app| {
            let args: Vec<String> = std::env::args().collect();
            let cwd = std::env::current_dir().map(|c| c.to_string_lossy().to_string()).unwrap_or_default();
            queue_args(app.handle(), &args, &cwd);
            Ok(())
        })
        .on_window_event(|window, event| {
            // Files dropped on the window open in new tabs, with their paths (so Save and Open with work).
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                for p in paths {
                    queue_file(window.app_handle(), p.clone());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![api, pending_tokens])
        .run(tauri::generate_context!())
        .expect("error while running Column TXT Viewer & Editor");
}
