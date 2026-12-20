import json, re, sys, os
order = json.load(open('/tmp/i18n/order.json'))
SKIP = {375,376,34,35,36,37,324,325,326,327,328,329,330,331,333,345,348,349,352,353,354,361,369,370,371}
TOK = re.compile(r'\{[a-z][\w:=\-]*\}|\{fill:-:\{count\}\}')
def toks(s): return sorted(re.findall(r'\{[a-z]\w*\}', s))
out_dir = '/tmp/src2/x/column_txt_reader_pwa/lang'
ok = True
for code in sys.argv[1:]:
    lines = open(f'/tmp/i18n/tr/{code}.txt', encoding='utf-8').read().split('\n')
    d = {}; seen = set()
    for ln in lines:
        if not ln.strip(): continue
        i, _, txt = ln.partition('\t')
        i = int(i); seen.add(i)
        key, kind = order[i]
        txt = txt.replace('\\n', '\n')
        if isinstance(kind, list):
            forms = {}
            for part in txt.split('|'):
                f, _, v = part.partition('=')
                forms[f.strip()] = v
            if 'other' not in forms: print(code, i, 'plural without other'); ok = False
            for f, v in forms.items():
                if '{n}' not in v and not (f in ('one', 'zero', 'two') ): print(code, i, f, 'missing {n}', v); ok = False
            d[key] = forms
        else:
            if toks(txt) != toks(key): print(code, i, 'placeholders differ:', toks(key), toks(txt)); ok = False
            if key.count('\n') != txt.count('\n'): print(code, i, 'newline count differs')
            d[key] = txt
    missing = [i for i in range(len(order)) if i not in seen and i not in SKIP]
    if missing: print(code, 'missing', missing); ok = False
    open(f'{out_dir}/{code}.js', 'w', encoding='utf-8').write(f'// {code}: interface texts (English text is the key).\nCTX_I18N[{json.dumps(code)}] = {{ s: ' + json.dumps(d, ensure_ascii=False, indent=0) + ' };\n')
    print(code, len(d), 'entries')
sys.exit(0 if ok else 1)
