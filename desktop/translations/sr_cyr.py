import re,sys
src=open('/tmp/i18n/tr/sr-latn.src',encoding='utf-8').read()
KEEP={'Ctrl','Shift','Alt','Enter','Esc','Delete','TXT','Tab','Windows','Column','Viewer','Editor','px','IV','one','few','other','n','d'}
dig={'lj':'љ','Lj':'Љ','LJ':'Љ','nj':'њ','Nj':'Њ','NJ':'Њ','dž':'џ','Dž':'Џ','DŽ':'Џ'}
single=dict(zip('abcčćdđefghijklmnoprsštuvzž','абцчћдђефгхијклмнопрсштувзж'))
single.update({k.upper():v.upper() for k,v in single.items()})
def tr(w):
    out='';i=0
    while i<len(w):
        two=w[i:i+2]
        if two in dig: out+=dig[two]; i+=2; continue
        out+=single.get(w[i],w[i]); i+=1
    return out
TOKEN=re.compile(r'\{[^}]*\}|\\n|\\d|[A-Za-zČĆĐŠŽčćđšž]+')
def conv(text):
    def rep(m):
        s=m.group(0)
        if s.startswith('{') or s.startswith('\\'): return s
        st=m.start()
        prev=text[st-1] if st>0 else ''
        nxt=text[m.end():m.end()+1]
        if s in KEEP: 
            if s in('one','few','other') and nxt!='=': return tr(s)
            if s in('n','d') and prev!='\\': return tr(s)
            return s
        if prev=='+' : return s
        if s=='A' and nxt in('−','+'): return s
        return tr(s)
    return TOKEN.sub(rep,text)
out=[]
for ln in src.split('\n'):
    if not ln.strip(): continue
    i,_,t=ln.partition('\t')
    out.append(i+'\t'+conv(t))
open('/tmp/i18n/tr/sr.txt','w',encoding='utf-8').write('\n'.join(out)+'\n')
