# Lê do game-checklists.com só fatos: nome, região e graça mais próxima. Descrições e imagens não são guardadas.
import re,sys,json,html,os
tx=lambda s: re.sub(r'\s+',' ',html.unescape(re.sub(r'<[^>]+>','',s))).strip()
o={}
for f in sorted(os.listdir(sys.argv[1])):
    if not f.endswith('.html') or f in('home.html','quests.html','weapons.html'): continue
    t=open(os.path.join(sys.argv[1],f)).read(); l=[]
    for m in re.finditer(r'<tr[^>]*id="([^"]+)"[^>]*>(.*?)</tr>',t,re.S):
        b=m[2]; n=re.search(r'class="item-name">(.*?)</div>',b,re.S)
        if not n: continue
        meta={}
        for q in re.finditer(r'class="item-meta-line">\s*<span class="er-meta-label">([^<]*)</span>(.*?)</div>',b,re.S): meta[q[1].strip(' :')]=[tx(a) for a in re.findall(r'<a [^>]*>(.*?)</a>',q[2],re.S)] or [tx(q[2])]
        l.append(dict(id=m[1],n=tx(n[1]),m=meta,tipo=[tx(a) for a in re.findall(r'class="item-type">(.*?)</div>',b,re.S)],perd=bool(re.search('missable',tx(b),re.I)),dlc=bool(re.search(r'badge[^>]*dlc|>\s*DLC\s*<',b,re.I))))
    o[f[:-5]]=l
json.dump(o,open(sys.argv[2],'w'),ensure_ascii=False)
import collections
for k,l in o.items():
    print(k,len(l),collections.Counter(a for x in l for a in x['m']).most_common(5),'perd',sum(x['perd'] for x in l),'dlc',sum(x['dlc'] for x in l)); print('   ',json.dumps(l[:2],ensure_ascii=False)[:420])
