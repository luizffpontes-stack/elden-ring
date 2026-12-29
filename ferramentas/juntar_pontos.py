import json,sys
B=sys.argv[1];o={'superficie':[],'subterraneo':[],'dlc':[]};M={'Hub':None,'surface':'superficie','underground':'subterraneo','dlc':'dlc'}
def w(x,c):
    if isinstance(x,dict) and 'x' in x and 'y' in x: o[c].append([x['x'],x['y']])
    elif isinstance(x,dict): [w(v,c) for v in x.values()]
    elif isinstance(x,list): [w(v,c) for v in x]
for f in ['locations/graces','locations/dungeons','locations/evergaols','locations/mausoleum','locations/mausoleum_coffin','enemies/story_bosses','enemies/other_bosses','key_items/golden_seeds','key_items/sacred_tears','key_items/scadutree','key_items/rspirit_ash']:
    d=json.load(open(f'{B}/DATA/{f}.json'))
    for k,v in d.items():
        if M.get(k): w(v,M[k])
json.dump(o,open(sys.argv[2],'w'));print({k:len(v) for k,v in o.items()})
