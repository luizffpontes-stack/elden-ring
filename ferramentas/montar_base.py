# Monta dados/itens.json e dados/mapa.json a partir de duas fontes MIT:
#   CreateDDy/EldenRing_MapInteractive (coordenadas) e Gobluebro/Elden-Ring-Checklist (listas),
# mais os fatos lidos de game-checklists.com: região, graça mais próxima e o aviso de perdível.
# Regra: só vira pino o que tem coordenada ou local escrito na fonte. O resto fica "sem_ponto".
# Uso: python3 ferramentas/montar_base.py <clone CreateDDy> <gobluebro.json> <pasta do mapa pintado> <dados> [gamechecklists.json]
import json, re, sys, os, unicodedata, collections, math
import numpy as np
from scipy.optimize import linear_sum_assignment
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import formas as F
C, G, MP, OUT = sys.argv[1:5]; GC = json.load(open(sys.argv[5])) if len(sys.argv) > 5 else {}
J = lambda f: json.load(open(f'{C}/DATA/{f}.json')); gob = json.load(open(G)); mapa = json.load(open(f'{MP}/mapa-formas.json'))
CAM = {'Hub': 'superficie', 'surface': 'superficie', 'underground': 'subterraneo', 'dlc': 'dlc'}
norm = lambda s: re.sub(r'[^a-z0-9+]+', '-', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower().replace("'", '')).strip('-')
def dentro(p, x, y):
    r = False
    for (a, b), (c, d) in zip(p, p[1:]+p[:1]):
        if (b > y) != (d > y) and x < (c-a)*(y-b)/(d-b)+a: r = not r
    return r
FORM = {'superficie': F.SUP, 'subterraneo': F.UND, 'dlc': F.DLC}
def regiao(cam, x, y):
    for r in reversed(FORM[cam]):
        if dentro(r[4], x, y): return r[0]
    def dist(r): # distância até a borda do polígono
        m = 1e9
        for (a, b), (c, d) in zip(r[4], r[4][1:]+r[4][:1]):
            t = max(0, min(1, ((x-a)*(c-a)+(y-b)*(d-b))/(((c-a)**2+(d-b)**2) or 1))); m = min(m, math.hypot(x-a-t*(c-a), y-b-t*(d-b)))
        return m
    r = min(FORM[cam], key=dist); return r[0] if dist(r) < 600 else None

itens, usados = [], set()
def add(cat, nome, local=None, p=None, prec='sem_ponto', reg=None, dlc=False, trofeu=False, perdivel=False, sufixo=None):
    i = b = f'{cat}-{norm(nome)}'
    if i in usados and sufixo: i = f'{b}-{norm(sufixo)}'
    n = 2
    while i in usados: i = f'{b}-{n}'; n += 1
    usados.add(i)
    if not p: prec = 'sem_ponto'
    itens.append(dict(id=i, categoria=cat, nome=nome, local=local, x=p and p[1], y=p and p[2], camada=p and p[0], regiao=(regiao(*p) if p else None) or reg, precisao=prec, trofeu=trofeu, perdivel=perdivel, dlc=bool(dlc)))

# --- lugares conhecidos ---
gracas = []
for c, rs in J('locations/graces').items():
    for r, l in rs.items(): gracas += [(g['name_en'].strip(), (CAM[c], g['x'], g['y'])) for g in l]
lugares = collections.defaultdict(list) # nome normalizado -> [(nome, ponto)]
for n, p in gracas: lugares[norm(n)].append((n, p))
for c, rs in J('locations/dungeons').items():
    for l in rs.values(): [lugares[norm(d['name_en'])].append((d['name_en'], (CAM[c], d['x'], d['y']))) for d in l]
for d in J('locations/evergaols')['surface']: lugares[norm(d['name_en'])].append((d['name_en'], ('superficie', d['x'], d['y'])))
GERAL = {norm(r[0]) for l in FORM.values() for r in l} | {norm(g['g']) for g in gob['bosses']} # nome de região não é um lugar
def lugar(txt): # só aceita nome de lugar escrito no texto e único no mapa; vence o nome mais comprido
    t = f'-{norm(txt)}-'; a = [(len(k), v[0]) for k, v in lugares.items() if len(k) > 6 and k not in GERAL and f'-{k}-' in t and len(v) == 1]
    return max(a)[1] if a else None
def perto(p): return min((g for g in gracas if g[1][0] == p[0]), key=lambda g: math.hypot(g[1][1]-p[1], g[1][2]-p[2]))[0]

# --- game-checklists.com: graça mais próxima de cada item ---
ERRO = {'Saintsbrige': 'Saintsbridge', 'Fort Haigth West': 'Fort Haight West', 'Smouldering Church': 'Smoldering Church', 'Lake Agheel North': 'Agheel Lake North', 'Tree-Path Cross': 'Three-Path Cross', 'Mausoleum Compoound': 'Mausoleum Compound', 'Table of Lost Grace': 'Roundtable Hold', 'Beastial Sanctum': 'Bestial Sanctum', 'Erdtree Santuary': 'Erdtree Sanctuary', 'Audience Pahtway': 'Audience Pathway', 'Leydell, Capital of Ash': 'Leyndell, Capital of Ash', "Spiritcaller's Cave": 'Spiritcaller Cave', 'Behind the Manor': 'Behind Caria Manor', 'Bridge Leading to Village': 'Bridge Leading to the Village', 'Outer Wall Battlegrounds': 'Outer Wall Battleground', 'Western Capital Rampart': 'West Capital Rampart', 'Carian Study Hall': 'Study Hall Entrance', 'Stranded Graveyard': 'Cave of Knowledge'} # grafias do site
SITE = {'Stormhill': 'Limgrave', 'Stormveil Castle': 'Limgrave', 'Dragonbarrow': "Greyoll's Dragonbarrow", 'Raya Lucaria Academy': 'Liurnia of the Lakes', 'Volcano Manor': 'Mt. Gelmir', 'Leyndell': 'Leyndell, Royal Capital', 'Ancient Ruins': 'Rauh Base', "Recluses' River": 'Scadu Altus', 'Roundtable Hold': 'Mesa-Redonda', 'Aqueduct-Facing Cliffs': 'Siofra River'}
semlugar = collections.Counter()
def do_site(x): # (nome do local, ponto ou None, região)
    g = x['m']['Site of Grace'][0]; g = ERRO.get(g, g); rg = SITE.get(x['m']['Region'][0], x['m']['Region'][0])
    for nome in (g, re.sub(r'\s*\(.*?\)$', '', g)):
        a = [q for q in gracas if norm(q[0]) == norm(nome)] or lugares.get(norm(nome), [])
        if len({q[1] for q in a}) > 1: a = [q for q in a if regiao(*q[1]) == rg]
        if len({q[1] for q in a}) == 1: return a[0][0], a[0][1], rg
    semlugar[g] += 1; return g, None, rg
limpo = lambda s: re.sub(r'^Ash of War: |\s*\(DLC\)', '', s).strip()
porsite = {}
for pag, cat in (('talismans', 'tali'), ('sorceries', 'feit'), ('incantations', 'enc'), ('ashes-of-war', 'cinzag'), ('spirit-ashes', 'cinzae'), ('crystal-tears', 'cristal'), ('achievements', 'final')):
    for x in GC.get(pag, []): porsite[f'{cat}|{norm(limpo(x["n"]))}'] = x
for pag, l in GC.items():
    if pag.startswith('w-'):
        for x in l: porsite.setdefault(f'lendaria|{norm(limpo(x["n"]))}', x)
MESMO = {'cristal|holy-shrouding-cracked-tear': 'cristal|holy-shrouding-crystal-tear', 'cristal|lightning-shrouding-cracked-tear': 'cristal|lightning-shrouding-crystal-tear', 'cristal|magic-shrouding-cracked-tear': 'cristal|magic-shrouding-crystal-tear', 'cristal|twiggy-cracked-tear': 'cristal|twigged-cracked-tear', 'cristal|crimson-crystal-tear': 'cristal|crimson-crystal-tear-1'}
ehdlc = lambda x, p: '(DLC)' in x['n'] or bool(p and p[0] == 'dlc') or x['m']['Region'][0] in DLCR
DLCR = {r[0] for r in F.DLC} | {'Ancient Ruins', "Recluses' River"}

for n, p in gracas: add('graca', n, n, p, 'exato', dlc=p[0] == 'dlc', sufixo=regiao(*p) or '')

# --- chefes ---
CH = []
for f in ('story_bosses', 'other_bosses'):
    for c, l in J(f'enemies/{f}').items(): CH += [(b['name_en'], (CAM[c], b['x'], b['y']) if b.get('x') else None, b.get('description_en', '')) for b in l]
for l in J('enemies/night_boss').values(): CH += [(b['name_en'], ('superficie', b['x'], b['y']), '') for b in l]
REG = {'Leyndell, Capital of Ash': 'Leyndell, Royal Capital', 'Elden Throne': 'Leyndell, Royal Capital', 'Finger Ruins Rhia': 'Cerulean Coast'}
TROFEU = set(map(norm, ["Godrick the Grafted", "Starscourge Radahn", "Morgott, the Omen King", "God-Devouring Serpent / Rykard, Lord of Blasphemy", "Malenia, Blade of Miquella", "Mohg, Lord of Blood", "Rennala, Queen of the Full Moon", "Beast Clergyman / Maliketh, the Black Blade", "Godfrey, First Elden Lord (Hoarah Loux)", "Godfrey, First Elden Lord (Golden Shade)", "Dragonlord Placidusax", "Lichdragon Fortissax", "Godskin Duo", "Fire Giant", "Dragonkin Soldier of Nokstella", "Regal Ancestor Spirit", "Ancestor Spirit", "Valiant Gargoyle & Valiant Gargoyle (Twinblade)", "Margit, the Fell Omen", "Red Wolf of Radagon", "Godskin Noble", "Magma Wyrm Makar", "Mohg, The Omen", "Mimic Tear", "Loretta, Knight of the Haligtree", "Astel, Naturalborn of the Void", "Leonine Misbegotten", "Royal Knight Loretta", "Elemer of the Briar", "Commander Niall"]))
# a mesma luta com grafia diferente nas duas fontes
IGUAL = {'Radagon of the Golden Order / Elden Beast': 'Radagon / Elden Beast', 'Beast Clergyman / Maliketh, the Black Blade': 'Maliketh, the Black Blade', 'God-Devouring Serpent / Rykard, Lord of Blasphemy': 'Rykard, Lord of Blasphemy', 'Godfrey, First Elden Lord (Hoarah Loux)': 'Godfrey, First Elden Lord', 'Rellana Twin Moon Knight': 'Rellana, Twin Moon Knight', 'Midra Lord of Frenzied Flame': 'Midra, Lord of Frenzied Flame', 'Messmer the Impaler / Base Serpent Messmer': 'Messmer the Impaler', 'Promised Consort Radahn / Radahn Consort of Miquella': 'Promised Consort Radahn'}
CONFERIDO = { # chefes noturnos: a região de cada coordenada identifica qual deles é
    "Night's Cavalry (Altus Plateau)": (3004, 3520), "Night's Cavalry (Forbidden Lands)": (5117, 3424), "Night's Cavalry (Duo)": (5314, 2443), "Night's Cavalry (Liurnia North)": (2239, 4134), "Night's Cavalry (Liurnia South)": (2838, 5533), "Night's Cavalry (Caelid Highway South)": (5389, 7035), "Night's Cavalry (Dragonbarrow East)": (6277, 5896), "Night's Cavalry (Limgrave)": (4062, 7140), "Night's Cavalry (Weeping Peninsula)": (4260, 8187), 'Deathbird (Limgrave)': (3840, 6723), 'Deathbird (Weeping Peninsula)': (4110, 8337), 'Deathbird (Capital Outskirts)': (4180, 2894), 'Deathbird (Liurnia of the Lakes)': (2388, 5647)}
unicos = {norm(b[0]): b for b in CH if b[1]}; quantos = collections.Counter(norm(b[0]) for b in CH if b[1])
VIZ = {'Limgrave': {'Limgrave', 'Weeping Peninsula'}, 'Caelid': {'Caelid', "Greyoll's Dragonbarrow"}, 'Leyndell, Royal Capital': {'Leyndell, Royal Capital', 'Altus Plateau'}}
for g in gob['bosses']:
    rg = REG.get(g['g'], g['g'])
    for b in g['i']:
        n = b['t']; pos = prec = loc = None; nn = norm(IGUAL.get(n, n)); m = re.search(r'\(([^)]+)\)$', n)
        if n in CONFERIDO: pos, prec = ('superficie', *CONFERIDO[n]), 'exato'
        elif quantos[nn] == 1 and not (g['d'] and unicos[nn][1][0] != 'dlc') and n != 'Godfrey, First Elden Lord (Golden Shade)' and sum(norm(IGUAL.get(x['t'], x['t'])) == nn for h in gob['bosses'] for x in h['i']) == 1: pos, prec = unicos[nn][1], 'exato'
        elif quantos[nn] >= 1: # mesmo nome em várias regiões: só vale se houver um único na região
            a = [c for c in CH if c[1] and norm(c[0]) == nn and regiao(*c[1]) in VIZ.get(rg, {rg})]
            if len(a) == 1: pos, prec = a[0][1], 'exato'
        if not pos and m and lugar(m.group(1)): loc, pos = lugar(m.group(1)); prec = 'ponto_mais_proximo'
        if not pos: # descrição da fonte cita a masmorra
            a = {lugar(c[2]) for c in CH if norm(c[0]) == norm(re.sub(r'\s*\(.*', '', n)) and rg.split(',')[0] in c[2]} - {None}
            if len(a) == 1: loc, pos = a.pop(); prec = 'ponto_mais_proximo'
        if not pos and nn in lugares and len(lugares[nn]) == 1: loc, pos = lugares[nn][0]; prec = 'ponto_mais_proximo'
        if pos and not loc: loc = perto(pos)
        add('chefe', n, loc or rg, pos, prec, rg, g['d'] or b['d'], norm(n) in TROFEU, n == 'Lichdragon Fortissax', sufixo=rg); itens[-1]['_g'] = g['g']

# chefes que faltam: o mesmo chefe na lista do site, quando só há um com esse nome na região
GRUPO = {'Weeping Peninsula': 'Limgrave', "Greyoll's Dragonbarrow": 'Caelid', 'Siofra River': 'Siofra River', 'Scaduview': 'Shadow Keep'}
base = lambda s: norm(re.sub(r'\(.*?\)|#\d+|\bDuo\b| – .*', '', s))
APELIDO = {'Black Knight Edreed': 'Black Knight Edredd', 'Bloodhound Knight Darriwil': 'Bloodhound Knight Darriwill', "Commander O'Neil": "Commander O'Neill", 'Blackgaol Knight': 'Knight of the Solitary Gaol', 'Abductor Virgins': 'Abductor Virgin Duo', 'Fell Twins': 'Fell Twin Duo', 'Jori, Elder Inquisitor': 'Jori, Elden Inquisitor', 'Nox Swordstress & Nox Priest': 'Nox Duo', 'Rugalea the Great Red Bear': 'Rugalea the Great Bear',
  # nomes diferentes para a mesma luta, casados pela região; onde o dragão foge, vale o segundo encontro
  'Erdtree Avatar (Northeast)': 'Erdtree Avatar (East Liurnia)', 'Erdtree Avatar (Southwest)': 'Erdtree Avatar (West Liurnia)', 'Glintstone Dragon Adula': 'Glintstone Dragon Adula #2', 'Ancient Dragon Lansseax': 'Ancient Dragon Lansseax #2',
  'Putrid Avatar (West Caelid)': 'Putrid Avatar (Caelid)', 'Putrid Avatar (East Caelid)': 'Putrid Avatar (Dragonbarrow)', 'Grave Warden Duelist (Auriza Side Tomb)': 'Grave Warden Duelist (Altus Plateau)', 'Godfrey, First Elden Lord (Golden Shade)': 'Godfrey, First Elden Lord (Golden)', 'Crystalian Spear & Crystalian Ringblade': 'Crystalian Duo (Altus Plateau)'}
POR_REGIAO = {('Cleanrot Knight', 'Caelid'): 'Cleanrot Knight Duo', ('Onyx Lord', 'Leyndell, Royal Capital'): 'Onyx Lord (Altus Plateau)', ('Black Blade Kindred', 'Forbidden Lands'): 'Black Blade Kindred (Forbidden Lands)', ('Dragonkin Soldier', 'Lake of Rot'): 'Dragonkin Soldier (Lake of Rot)', ('Death Knight', 'Scadu Altus'): 'Death Knight (Fog Rift Catacombs)'}
grupo = lambda r: GRUPO.get(r, r)
sb = [dict(x, r=grupo(SITE.get(x['m']['Region'][0], x['m']['Region'][0]))) for x in GC.get('bosses', [])]
usado = set(); falta = []
for i in [i for i in itens if i['categoria'] == 'chefe']:
    gr = grupo(REG.get(i['_g'], i['_g'])); alvo = POR_REGIAO.get((i['nome'], i['_g'])) or APELIDO.get(i['nome'], i['nome'])
    a = [x for x in sb if norm(x['n']) == norm(alvo)] or [x for x in sb if base(x['n']) == base(alvo) and x['r'] == gr]
    if len(a) != 1: a = [x for x in sb if base(x['n']) == base(alvo)]
    irmaos = [j for j in itens if j['categoria'] == 'chefe' and base(APELIDO.get(j['nome'], j['nome'])) == base(alvo) and (len(a) == 1 and a[0]['r'] == grupo(REG.get(j['_g'], j['_g'])) or j is i)]
    if len(a) == 1 and (len(irmaos) == 1 or i['nome'] in APELIDO or (i['nome'], i['_g']) in POR_REGIAO):
        if i['precisao'] == 'sem_ponto':
            loc, p, rg = do_site(a[0]); i.update(local=loc, regiao=(regiao(*p) if p else None) or i['regiao'] or rg)
            if p: i.update(x=p[1], y=p[2], camada=p[0], precisao='ponto_mais_proximo')
    elif i['precisao'] == 'sem_ponto': falta.append((i['nome'], gr, [x['n']+'/'+x['r'] for x in a][:4]))
print('chefes sem par:', len(falta), falta)

# --- itens cujo lugar a fonte liga a uma masmorra, prisão ou chefe ---
nomes = {}
for f in os.listdir(f'{C}/DATA/items'):
    for k, v in json.load(open(f'{C}/DATA/items/{f}')).items(): nomes[k] = v.get('name_en', '')
onde = {}
def liga(l, loc, p):
    for k in l or []:
        if isinstance(k, str):
            b, _, v = k.partition('|'); n = nomes.get(b)
            if n: onde.setdefault(norm(re.sub(r'^Ash of War:\s*', '', n)+(' '+v if v else '')), (loc, p))
for c, rs in J('locations/dungeons').items():
    for l in rs.values(): [liga(d['loot'], d['name_en'], (CAM[c], d['x'], d['y'])) for d in l]
for d in J('locations/evergaols')['surface']: liga(d['loot_items'], d['name_en'], ('superficie', d['x'], d['y']))
for f in ('story_bosses', 'other_bosses', 'night_boss'):
    for c, l in J(f'enemies/{f}').items():
        for b in l:
            if b.get('x'): p = (CAM.get(c, 'superficie'), b['x'], b['y']); liga(b.get('loot_items'), perto(p), p)
lend = {norm(i['t']) for g in gob['achievements'] for i in g['i']}
VARIANTE = {'nobles-slender-sword': None}
def item(cat, i):
    n = i['t']; k = norm(n); x = porsite.pop(MESMO.get(f'{cat}|{k}', f'{cat}|{k}'), None); loc = p = rg = None
    if k in onde: loc, p = onde[k]
    elif x: loc, p, rg = do_site(x)
    add(cat, n, loc, p, 'ponto_mais_proximo', rg, i['d'] or (x and ehdlc(x, p)) or (p and p[0] == 'dlc'), k in lend or k.replace('-ashes', '') in lend, n == 'Bolt of Gransax' or bool(x and x['perd']))
col = {g['g']: g['i'] for g in gob['collectables']}; mag = {g['g']: g['i'] for g in gob['spells']}; con = {g['g']: g['i'] for g in gob['achievements']}
for cat, l in (('tali', col['Talismans']), ('enc', mag['Incantations']), ('feit', mag['Sorceries']), ('cinzag', mag['Ashes of War']), ('cinzae', col['Spirit Ashes and Puppets']), ('cristal', col['Crystal Tears']), ('lendaria', con['Legendary Armaments'])):
    for i in l: item(cat, i)
for k, x in list(porsite.items()): # o que só o site lista
    if k.startswith('cristal|'): loc, p, rg = do_site(x); add('cristal', limpo(x['n']), loc, p, 'ponto_mais_proximo', rg, ehdlc(x, p), False, x['perd']); print('novo:', x['n'])
for x in GC.get('paintings', []): loc, p, rg = do_site(x); add('pintura', limpo(x['n']), loc, p, 'ponto_mais_proximo', rg, ehdlc(x, p), False, x['perd'])
PEDRA = ['Twin Maiden', 'Oridys', 'Converted Tower', 'Red Wolf', 'Testu', 'Seluvis', 'Maggie', 'Lenne']
for n, k in enumerate(PEDRA, 1):
    x = next(x for x in GC['memory-stones'] if k in x['n']); loc, p, rg = do_site(x); add('memoria', f'Memory Stone {n}', loc, p, 'ponto_mais_proximo', rg); itens[-1]['nome'] = x['n']

# --- pontos de coleta com coordenada própria ---
def pontos(f, cat, nome, pag=None):
    ps = [(CAM[c], d['x'], d['y']) for c, gs in J(f).items() for l in gs.values() for d in l]
    s = [(x, do_site(x)) for x in GC.get(pag, [])]; par = {}
    if s: # cada entrada do site vai para a coordenada mais próxima da graça citada, sem repetir
        d = np.array([[math.hypot(a[1]-q[1][1], a[2]-q[1][2]) if q[1] and q[1][0] == a[0] else 5e3 for _, q in s] for a in ps])
        for a, b in zip(*linear_sum_assignment(d)):
            v = d[a, b]; claro = v < 450 and np.partition(d[a], 1)[1] > v*1.6 and (len(ps) < 2 or np.partition(d[:, b], 1)[1] > v*1.6)
            par[a] = (b, claro, v < 450)
    ini = sum(i['categoria'] == cat for i in itens)
    for n, p in enumerate(ps):
        x, q = s[par[n][0]] if n in par else (None, None); certo = n in par and par[n][1]; k = f'{nome} {ini+n+1}'
        if certo: # só há um ponto possível: junta o nome do site com a coordenada
            add(cat, k, q[0], p, 'exato', None, p[0] == 'dlc', False, x['perd']); itens[-1]['nome'] = x['n']; pass
        elif x and par[n][2]: # há um item destes aqui, mas o vizinho poderia ser o do nome
            add(cat, k, q[0], p, 'aproximado', None, p[0] == 'dlc', False, x['perd']); itens[-1]['nome'] = x['n']
        elif x: # dúvida sobre qual é qual: vale a graça que o site indica
            add(cat, k, q[0], q[1], 'ponto_mais_proximo', q[2], ehdlc(x, q[1]), False, x['perd']); itens[-1]['nome'] = x['n']
        else: add(cat, k, perto(p), p, 'exato', None, p[0] == 'dlc')
    ja = {v[0] for v in par.values()}
    for b, (x, q) in enumerate(s):
        if b not in ja: n = sum(i['categoria'] == cat for i in itens)+1; add(cat, f'{nome} {n}', q[0], q[1], 'ponto_mais_proximo', q[2], ehdlc(x, q[1]), False, x['perd']); itens[-1]['nome'] = x['n']
pontos('key_items/golden_seeds', 'semente', 'Golden Seed', 'golden-seeds'); pontos('key_items/sacred_tears', 'lagrima', 'Sacred Tear', 'sacred-tears')
pontos('key_items/scadutree', 'scadu', 'Scadutree Fragment', 'scadutree-fragments'); pontos('key_items/rspirit_ash', 'rever', 'Revered Spirit Ash', 'revered-spirit-ashes')
pontos('locations/mausoleum', 'mausoleu', 'Walking Mausoleum'); pontos('locations/mausoleum_coffin', 'mausoleu', 'Remembrance Coffin')
for n in ('Elden Lord', 'Age of the Stars', 'Lord of Frenzied Flame', 'Great Rune', 'Erdtree Aflame', 'God-Slaying Armament'):
    x = porsite.get('final|'+norm(n)); loc, p, rg = do_site(x) if x else (None, None, None); add('final', n, loc, p, 'ponto_mais_proximo', rg, trofeu=True)
add('final', 'Roundtable Hold', 'Roundtable Hold', lugares['roundtable-hold'][0][1], 'exato', trofeu=True)

# --- armas, escudos, cookbooks, gestos e quests: região e graça vêm do site ---
ARMAS = {'adaga': ('w-daggers', 'Adagas'), 'espada': ('w-swords', 'Espadas retas e estocadas'), 'espadao': ('w-greatswords', 'Espadões'), 'curva': ('w-curved-weapons', 'Lâminas curvas'), 'katana': ('x-katanas', 'Katanas'), 'machado': ('w-axes', 'Machados'), 'martelo': ('w-hammers', 'Martelos e manguais'), 'lanca': ('w-spears', 'Lanças e alabardas'), 'colossal': ('w-colossal-weapons', 'Armas colossais'), 'especial': ('w-special-weapons', 'Chicotes, garras e punhos'), 'arco': ('x-ranged-weapons', 'Arcos e bestas'), 'cajado': ('w-staves', 'Cajados'), 'selo': ('x-sacred-seals', 'Selos sagrados'), 'escudo': ('x-shields', 'Escudos'), 'tocha': ('x-torches', 'Tochas')}
OUTROS = {'cookbook': ('x-cookbooks', 'Cookbooks'), 'gesto': ('x-gestures', 'Gestos'), 'quest': ('quests', 'Quests de personagens')}
jalend = {norm(i['nome']) for i in itens if i['categoria'] == 'lendaria'} # estas já têm categoria própria
for cat, (pag, _) in {**ARMAS, **OUTROS}.items():
    for x in GC.get(pag, []):
        if norm(limpo(x['n'])) in jalend: continue
        loc, p, rg = do_site(x); add(cat, limpo(x['n']), loc, p, 'ponto_mais_proximo', rg, ehdlc(x, p) or any('DLC' in t for t in x['tipo']), False, x['perd'])
# armadura: só vira pino se o texto da fonte cita um único lugar (ou um único chefe), e sempre como aproximado
chefeid = {x['id']: x for x in GC.get('bosses', [])}
for x in GC.get('x-armor-sets', []):
    g, b = x['cita']['gracas'], x['cita']['chefes']; loc = p = rg = None
    if len(g) == 1 and not b: loc, p, _ = do_site(dict(m={'Site of Grace': [g[0][1]], 'Region': ['']}))
    elif len(b) == 1 and not g and b[0][0] in chefeid: loc, p, rg = do_site(chefeid[b[0][0]])
    add('armadura', limpo(x['n']), loc if p else None, p, 'aproximado', rg, '(DLC)' in x['n'] or bool(p and p[0] == 'dlc'), False, x['perd'])

GRUPOS = [dict(id='chefes', nome='Chefes', cats=['chefe']), dict(id='armas', nome='Armas', cats=['lendaria', *ARMAS]), dict(id='itens', nome='Itens', cats=['tali', 'cristal', 'cookbook', 'gesto', 'pintura']),
  dict(id='armaduras', nome='Armaduras', cats=['armadura']), dict(id='magias', nome='Magias e cinzas', cats=['feit', 'enc', 'cinzag', 'cinzae']), dict(id='melhorias', nome='Melhorias', cats=['semente', 'lagrima', 'scadu', 'rever', 'memoria']),
  dict(id='quests', nome='Quests', cats=['quest', 'final']), dict(id='locais', nome='Graças', cats=['graca', 'mausoleu'])]
CATS = {'graca': 'Locais de Graça', 'chefe': 'Chefes', 'tali': 'Talismãs', 'enc': 'Encantamentos', 'feit': 'Feitiços', 'cinzag': 'Cinzas de guerra', 'cinzae': 'Cinzas espirituais', 'cristal': 'Lágrimas de cristal', 'semente': 'Sementes douradas', 'lagrima': 'Lágrimas sagradas', 'scadu': 'Fragmentos de Scadutree', 'rever': 'Cinzas reverenciadas', 'memoria': 'Pedras da memória', 'lendaria': 'Armas lendárias', 'pintura': 'Pinturas', 'mausoleu': 'Mausoléus e caixões', 'final': 'Finais e marcos'}
CATS.update({k: v[1] for k, v in {**ARMAS, **OUTROS}.items()}, armadura='Conjuntos de armadura')
for i in itens: i.pop('_g', None)
print('graças do site sem coordenada:', dict(semlugar))
os.makedirs(OUT, exist_ok=True)
json.dump(itens, open(f'{OUT}/itens.json', 'w'), ensure_ascii=False, indent=0); json.dump(dict(categorias=CATS, grupos=GRUPOS, mapa=mapa), open(f'{OUT}/mapa.json', 'w'), ensure_ascii=False)
for c in mapa.values(): open(f'{OUT}/{c["terreno"]["arquivo"]}', 'wb').write(open(f'{MP}/{c["terreno"]["arquivo"]}', 'rb').read())
r = collections.defaultdict(collections.Counter)
for i in itens: r[CATS[i['categoria']]][i['precisao']] += 1
for k, v in r.items(): print(f'{k:26}', sum(v.values()), dict(v))
print('total', len(itens), 'troféu', sum(i['trofeu'] for i in itens), 'perdível', [i['nome'] for i in itens if i['perdivel']], 'sem região com ponto', [i['nome'] for i in itens if i['x'] and not i['regiao']][:9])
