import re,json,sys
D,S=sys.argv[1:3]
STR=re.compile(r'"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`',re.S)
def texto(b):
    urls=re.findall(r'https?://[^"\s`]+',b)
    out=[]
    for m in STR.finditer(b):
        s=m.group(1) if m.group(1) is not None else m.group(2)
        for part in (STR.findall(s) if '${' in s else [(s,'')]):
            p=part[0] or part[1]
            if '${' in s: pass
            if p.startswith('http'): continue
            out.append(p.replace('\\"','"'))
    t=re.sub(r'<[^>]+>','',' '.join(out)); t=t.replace('Map Link',' ').replace('[','').replace(']','')
    return re.sub(r'\s+',' ',t).strip(),urls
r={}
for f in 'achievements bosses graces collectables quests upgrades weapons spells armor'.split():
    t=open(f'{D}/{f}.ts',encoding='utf8').read()
    t=re.sub(r'/\*.*?\*/','',t,flags=re.S); t=re.sub(r'(?<!:)//.*','',t)
    gs=[]
    for g in re.split(r'\n  \{\n',t)[1:]:
        h,_,b=g.partition('requirements:')
        n=re.search(r'name:\s*"([^"]*)"',h)
        if not n: continue
        its=[]
        for q in re.split(r'\n\s+id:\s*"[^"]*",?',b)[1:]:
            d=q.partition('description:')[2]; tx,u=texto(re.split(r'\n\s+isDLC',d)[0])
            its.append({'t':tx,'u':u,'d':'isDLC: true' in q})
        gs.append({'g':n.group(1),'d':'isDLC: true' in h,'i':its})
    r[f]=gs
json.dump(r,open(S,'w'),ensure_ascii=False)
for f,l in r.items():
    print('\n##',f,sum(len(g['i']) for g in l))
    for g in l:
        print(' >',g['g'],len(g['i']),'DLC' if g['d'] else '',sum(i['d'] for i in g['i']))
        k={'bosses':400,'upgrades':400,'collectables':4,'spells':5,'achievements':10}.get(f,0)
        for i in g['i'][:k]: print('     ',i['t'][:150],'[D]' if i['d'] else '')
