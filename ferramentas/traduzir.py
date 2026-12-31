# Nomes em português do Brasil. Uso: python3 -I ferramentas/traduzir.py PASTA_ERTOOLS dados
# Fonte: textos oficiais do jogo em github.com/soarqin/ERTools (data/gen/text), inglês e português com o mesmo número.
# O que o jogo não nomeia (descrição do lugar, "conjunto de", variantes) é montado aqui com as palavras oficiais.
import json, re, os, sys, collections as C
D, S = sys.argv[1]+'/data/gen/text/', sys.argv[2]
def ler(l):
    o = {}
    for f in sorted(os.listdir(D+l)):
        for x in open(D+l+'/'+f, encoding='utf-8-sig'):
            q = x.rstrip('\r\n').split('\t', 1)
            if len(q) == 2 and 'ERROR' not in q[1]: o[(f.replace('_dlc01', '').replace('.txt', ''), q[0])] = q[1].strip()
    return o
en, pt = ler('engus'), ler('porbr')
n = lambda s: re.sub(r'[^a-z0-9+]+', ' ', s.lower().replace("'", '').replace('’', '').replace('é', 'e')).strip()
T = C.defaultdict(lambda: C.defaultdict(C.Counter))
for k, v in en.items():
    if v and pt.get(k): T[k[0]][n(v)][pt[k]] += 1
def oficial(s, *ts):
    for t in ts:
        if n(s) in T[t]: return T[t][n(s)].most_common(1)[0][0]
LUGAR = ('PlaceName', 'NpcName')
# lugares que a lista descreve com palavras próprias
DESC = {'Belurat Cross': 'Cruz de Belurat', 'Belurat Main Hall': 'Salão Principal de Belurat', 'Bestial Sanctum Path': 'Caminho do Santuário Bestial', 'Castle Ensis Checkpoint Cross': 'Cruz do Ponto de Controle do Castelo Ensis', 'Castle Front Camp': 'Acampamento da Frente do Castelo', 'Cerulean Coast West Cave': 'Caverna da Costa Cerúlea, Oeste', "Charo's Hidden Grave Hippopotamus": 'Hipopótamo do Túmulo Escondido de Charo', 'Dynasty Mausoleum': 'Mausoléu da Dinastia', 'Ellac River': 'Rio Ellac', 'First Rise Fat Inquisitor': 'Inquisidor gordo da Primeira Torre', 'First Rise Statue': 'Estátua da Primeira Torre', 'Haligtree Drainage Channel': 'Canal de Drenagem da Árvore Sacra', 'Highroad Camp': 'Acampamento da Estrada Principal', 'Impassable Greatbridge Path': 'Caminho da Grande Ponte Intransponível', 'Main Academy Gate Bridge': 'Ponte do Portão Principal da Academia', 'Mohgwyn Blood Lake': 'Lago de sangue de Mohgwyn', 'Moorth Ruins Camp': 'Acampamento das Ruínas Moorth', 'Moorth Ruins Cave': 'Caverna das Ruínas Moorth', 'Moorth Ruins Cliff': 'Penhasco das Ruínas Moorth', 'Moorth Ruins Cross': 'Cruz das Ruínas Moorth', 'Moorth Ruins Shadowpot': 'Portador de jarro das Ruínas Moorth', 'Ordina': 'Ordina', 'Outer Wall Phantom Tree Camp': 'Acampamento do Bosque Espectral da Muralha Externa', 'Prospect Town Graveyard': 'Cemitério da Cidade Prospecta', 'Putrid Tree Spirit, War-Dead Catacombs': 'Espírito de Árvore Pútrida, Catacumbas dos Mortos de Guerra', 'Rauh Ancient Ruins Cross': 'Cruz das Antigas Ruínas de Rauh', 'Rauh Ancient Ruins East Shadowpot': 'Portador de jarro das Antigas Ruínas de Rauh, Leste', 'Rauh Ancient Ruins West Shadowpot': 'Portador de jarro das Antigas Ruínas de Rauh, Oeste', 'Rauh Ancient Ruins Shadowpot': 'Portador de jarro das Antigas Ruínas de Rauh', 'Rauh Ancient Ruins Hippopotamus': 'Hipopótamo das Antigas Ruínas de Rauh', 'Rauh Gazebo': 'Coreto de Rauh', 'Raya Lucaria Courtyard': 'Pátio de Raya Lucaria', "Recluses' River Hippopotamus": 'Hipopótamo do Rio dos Reclusos', "Recluses' River Waterfall": 'Cachoeira do Rio dos Reclusos', 'Scorched Ruins Cliff': 'Penhasco das Ruínas Queimadas', 'Scorched Ruins Graveyard': 'Cemitério das Ruínas Queimadas', 'Second-Floor Chamber Chandelier': 'Lustre da Câmara do Segundo Andar', 'Spiral Rise Cross': 'Cruz da Torre Espiral', 'Spiral Rise Rooftops': 'Telhados da Torre Espiral', 'Spiral Rise Statue': 'Estátua da Torre Espiral', 'Spiral Rise Tower': 'Alto da Torre Espiral', 'Starting Keepsake': 'Recordação inicial', 'Stone Coffin Fissure Cross': 'Cruz da Fissura dos Caixões de Pedra', 'Storehouse Cross': 'Cruz do Armazém', 'Stormveil Castle Ramparts': 'Muralhas do Castelo Tempesvéu', "Ulcerated Tree Spirit, Fringefolk Hero's Grave": 'Espírito de Árvore Inflamada, Tumba do Herói da Periferia', "Ulcerated Tree Spirit, Giants' Mountaintop Catacombs": 'Espírito de Árvore Inflamada, Catacumbas da Montanha dos Gigantes', 'Under Stormveil Castle': 'Embaixo do Castelo Tempesvéu', 'Upper Belurat Shadowpot': 'Portador de jarro do alto de Belurat', 'Upper Belurat Statue': 'Estátua do alto de Belurat', 'Viaduct Minor Tower Shadowpot': 'Portador de jarro da Torre Menor do Viaduto', 'Windmill Village East': 'Vilarejo do Moinho de Vento, Leste', 'Windmill Village South': 'Vilarejo do Moinho de Vento, Sul', 'Kenneth Haight': 'Kenneth Haight', 'Sellia': 'Sellia', 'Nokstella': 'Nokstella',
 'Northeast': 'Nordeste', 'Southwest': 'Sudoeste', 'Duo': 'Dupla', 'Golden Shade': 'Sombra Dourada', 'Twinblade': 'Lâmina Dupla', 'Hoarah Loux': 'Hoarah Loux', 'Liurnia North': 'Liurnia Norte', 'Liurnia South': 'Liurnia Sul', 'West Caelid': 'Caelid Oeste', 'East Caelid': 'Caelid Leste', 'Dragonbarrow East': 'Fenda do Dragão Leste', 'Spear': 'Lança', 'Staff': 'Cajado'}
def lugar(s):
    m = re.match(r'(.*?)( #\d+)?$', s); return (oficial(m[1], *LUGAR) or DESC.get(m[1]) or m[1])+(m[2] or '')
# nomes que não existem iguais no jogo
FIXO = {'Crystalian': 'Cristaliano', 'Crystalian Spear': 'Cristaliano (Lança)', 'Crystalian Ringblade': 'Cristaliano (Lâmina Circular)', 'Spirit-Caller Snail': 'Lesma Invocadora de Espíritos', 'Abductor Virgins': 'Donzelas Sequestradoras', 'Fell Twins': 'Gêmeos Caídos', "Fia's Champions": 'Campeões de Fia', 'Nox Priest': 'Sacerdote Nox', 'Misbegotten Warrior': 'Guerreiro Bastardo', 'Putrid Crystalian Trio': 'Trio de Cristalianos Pútridos', 'Radahn Consort of Miquella': 'Radahn, Consorte de Miquella', 'Walking Mausoleum': 'Mausoléu Errante', 'Remembrance Coffin': 'Caixão de Lembrança',
 'Elden Lord': 'Lorde Prístino', 'Age of the Stars': 'Era das Estrelas', 'Lord of Frenzied Flame': 'Lorde da Chama Frenética', 'Great Rune': 'Grande Runa', 'Erdtree Aflame': 'Térvore em Chamas', 'God-Slaying Armament': 'Arma Matadora de Deuses',
 'Bloody Finger Yura': 'Yura, Caçador de Dedos Sangrentos', 'Iron Fist Alexander': 'Alexander, o Jarro Guerreiro', 'Irina & Edgar': 'Irina e Edgar', 'The Great-Jar': 'O Grande Jarro', 'Brother Corhyn & Goldmask': 'Irmão Corhyn e Máscara de Ouro', 'Count Ymir': 'Conde Ymir', 'Crucible Knight Ordovis': 'Cavaleiro do Crisol Ordovis', 'Black Knight Edreed': 'Cavaleiro Negro Edreed', 'Great Omenkill Cleaver': oficial('Great Omenkiller Cleaver', 'WeaponName'), 'Gowry & Millicent': 'Gowry e Millicent', 'Elder Dragon Greyoll': 'Dragão Ancião Greyoll'}
SO = {'head': 'cabeça', 'helmet': 'cabeça', 'chest': 'torso', 'hands': 'mãos', 'legs': 'pernas'}
def pecas(s): # "(Head, Chest only)" -> "(só cabeça e torso)"
    a = s.lower(); sem = a.startswith('no '); l = [SO['hands' if w == 'gloves' else w] for w in re.findall(r'head|helmet|chest|hands|legs|gloves', a)]
    return f"({'sem' if sem else 'só'} {' e '.join([', '.join(l[:-1]), l[-1]] if len(l) > 1 else l)})" if l else '(DLC Tarnished)' if 'tarnished' in a else f'({s})'
ARM = {'High Page': 'de Pajem Maior', 'War Surgeon': 'de Cirurgião de Guerra', 'Albinauric': 'Albináurico', 'Aristocrat': 'Aristocrático', 'Old Aristocrat': 'Aristocrático Velho', "Azur's Glintstone": 'Pedrilhante de Azur', "Lusat's Glintstone": 'Pedrilhante de Lusat', 'Bloodsoaked': 'Ensanguentado', 'General Radahn': 'do General Radahn', 'Goldmask': 'do Máscara de Ouro', 'Guardian': 'de Guardião', 'Guilty': 'do Culpado', 'House Marais': 'de Marais', 'Kaiden': 'Kaideniano', 'Lazuli Sorcerer': 'de Feiticeiro Lazuli', 'Omen': 'de Agouro', 'Queen of the Full Moon': 'da Rainha da Lua Cheia', 'Raptor': 'de Ave de Rapina', 'Raya Lucarian Sorcerer': 'de Feiticeiro de Raya Lucaria', 'Twinned': 'Gêmeo', 'Dane': 'de Dane', 'Hornsent': 'do Enviado do Chifre', 'Solitude': 'da Solidão', 'Highland Warrior': 'de Guerreiro do Planalto', 'Perfumer': 'de Perfumista', 'Perfumer Traveler': 'de Perfumista Viajante', 'Fire Monk': 'de Monge do Fogo', 'Night Maiden': 'de Donzela da Noite', 'Divine Beast': 'da Fera Divina', 'Divine Bird': 'do Pássaro Divino', 'Messmer Soldier': 'de Soldado de Messmer', 'Juvenile Scholar': 'de Neófito', **{f'{a} Foot Soldier': f'de Soldado de Infantaria de {b}' for a, b in (('Godrick', 'Godrick'), ('Leyndell', 'Leyndell'), ('Radahn', 'Radahn'), ('Raya Lucarian', 'Raya Lucaria'))}, 'Haligtree Foot Soldier': 'de Soldado de Infantaria da Árvore Sacra', 'Mausoleum Foot Soldier': 'de Soldado de Infantaria do Mausoléu', 'Mausoleum Soldier': 'de Soldado do Mausoléu', 'Raya Lucarian Soldier': 'de Soldado de Raya Lucaria'}
PECA = {'Imp Heads': 'Cabeças de Demônio', 'Scarab Masks': 'Máscaras de Escaravelho', 'Surcoats': 'Túnicas', "Lord of Blood's Robes": 'Robe do Lorde do Sangue'}
prot = [(v, pt[k]) for k, v in en.items() if k[0] == 'ProtectorName' and v and pt.get(k)]
def armadura(s):
    if 'Tarnished DLC' in s: return None
    m = re.match(r'(.*?)( [AB])?(?: \(((?:only|no|head|helmet|chest).*)\))?$', s, re.I); b, ab, q = m[1], m[2] or '', m[3]; sel = ' '+pecas(q) if q else ''
    if not b.endswith(' Set'): r = PECA.get(b) or oficial(b, 'ProtectorName'); return r and r+sel
    x = re.sub(r"'s$", '', b[:-4]); r = ARM.get(x)
    if not r: # o final comum aos nomes das peças ("Elmo de X", "Botas de X") é o nome do conjunto
        l = [q_.split() for a, q_ in prot if n(a).startswith(n(x)+' ') or n(a).startswith(n(x+"'s")+' ')]; l = [z for z in l if z[-1] not in ('(Leve)', '(Alterada)', '(Alterado)')]; c = []
        for t in zip(*[z[::-1] for z in l]):
            if len(set(t)) > 1: break
            c.append(t[0])
        r = ' '.join(c[::-1]) if len(l) > 1 else None
    return r and f'Conjunto {r}{ab}{sel}'
TAB = {'graca': LUGAR, 'chefe': ('NpcName', 'PlaceName'), 'tali': ('AccessoryName',), 'cinzag': ('GemName',), 'quest': ('NpcName', 'GoodsName')}
ARMAS = 'lendaria adaga espada espadao curva katana machado martelo lanca colossal especial arco cajado selo escudo tocha'.split()
def parte(s, ts): return FIXO.get(s) or oficial(s, *ts)
def nome(i):
    s, c = i['nome'], i['categoria']
    if c == 'armadura': return armadura(s)
    if c == 'cinzag': r = oficial('Ash of War: '+s, 'GemName') or 'Nenhuma habilidade'*(s == 'No Skill') or None; r = r and re.sub(r'^Cinzas? da Guerra: ', '', r); return r and r[0].upper()+r[1:]
    ts = TAB.get(c) or (('WeaponName',) if c in ARMAS else ('GoodsName', 'PlaceName'))
    if ' – ' in s: a, b = s.split(' – ', 1); return f"{oficial(a, 'GoodsName')} – {lugar(b)}"
    m = re.match(r'(.*?)( #\d+| \d+)$', s)
    if r := parte(s, ts): return r
    if m and (r := parte(m[1], ts)): return r+m[2]
    if s.startswith('Painting - '): return oficial(s[11:], 'GoodsName') or oficial(f'"{s[11:]}" Painting', 'GoodsName') or oficial(f'The {s[11:]} Painting', 'GoodsName')
    if 'Cookbook' in s: return oficial(re.sub(r' Cookbook', "'s Cookbook", s), 'GoodsName') or oficial(s.replace(' [1]', ''), 'GoodsName') or next((pt[k] for k, v in en.items() if n(v).endswith(n(s)) and pt.get(k)), None)
    if c == 'chefe':
        m = re.match(r'(.*) \(((?!Spear|Staff|Twinblade).*)\)$', s); base, onde = (m[1], m[2]) if m else (s, None); o = []
        for a in re.split(r'( & | / | and )', base):
            if a in (' & ', ' and '): o.append(' e '); continue
            if a == ' / ': o.append(a); continue
            q = re.match(r'(.*) \((.*)\)$', a); r = parte(q[1] if q else a, ts)
            if not r and a.endswith(' Duo'): r = parte(a[:-4], ts); r = r and r+' (Dupla)'
            if not r: return None
            o.append(r+(f' ({DESC[q[2]]})' if q else ''))
        return ''.join(o)+(f' ({lugar(onde)})' if onde else '')
itens = json.load(open(f'{S}/itens.json')); falta = []
NOMES = {}
for i in itens:
    r = nome(i)
    if r is None and i['categoria'] == 'quest': r = i['nome'] # nome próprio
    if r is None: falta.append((i['categoria'], i['nome']))
    elif r != i['nome']: NOMES[i['id']] = r
loc = {l: lugar(l) for l in sorted({i['local'] for i in itens if i['local']})}; reg = {r: 'Mesa-Redonda' if r == 'Mesa-Redonda' else lugar(r) for r in sorted({i['regiao'] for i in itens if i['regiao']})}
json.dump({'itens': NOMES, 'locais': {a: b for a, b in loc.items() if a != b}, 'regioes': {a: b for a, b in reg.items() if a != b}}, open(f'{S}/nomes-ptbr.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(itens), 'itens;', len(falta), 'ficaram em inglês:', falta); print('iguais', [l for l in loc if loc[l] == l], [i['nome'] for i in itens if i['id'] not in NOMES and (i['categoria'], i['nome']) not in falta])
por = {i['id']: i for i in itens}
if len(sys.argv) > 3:
    for c in sys.argv[3].split(','): print('\n'+c, '; '.join(NOMES.get(i['id'], '='+i['nome']) for i in itens if i['categoria'] == c))
