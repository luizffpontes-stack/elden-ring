# Gera o relevo (WebP) e os contornos (mapa-formas.json) a partir de formas.py. Precisa de numpy, scipy, pillow e scikit-image.
# Uso: python3 ferramentas/pintar_mapa.py <pontos.json> <pasta de saída>
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from skimage import measure
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import formas as F
pontos = json.load(open(sys.argv[1])); saida = sys.argv[2]; os.makedirs(saida, exist_ok=True)
rgb = lambda h: np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], float)

def ruido(h, w, escala, sem, oit=5):
    r = np.random.default_rng(sem); a = np.zeros((h, w)); amp = 1
    for o in range(oit):
        n = max(2, escala / 2**o); g = r.standard_normal((int(h/n)+4, int(w/n)+4))
        yy, xx = np.mgrid[0:h, 0:w]; a += amp * nd.map_coordinates(g, [yy/n+1, xx/n+1], order=3, mode='nearest'); amp *= .5
        if n <= 2: break
    return a / a.std()

def camada(nome, regs, agua, ilhas, canais, u, fundo, sem):
    P = [p for r in regs for p in r[4]]; m = 620
    x0, y0 = min(p[0] for p in P)-m, min(p[1] for p in P)-m
    w, h = int((max(p[0] for p in P)+m-x0)/u), int((max(p[1] for p in P)+m-y0)/u)
    t = lambda pts: [((x-x0)/u, (y-y0)/u) for x, y in pts]
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    dx = (ruido(h, w, 170/u, sem) * 17 + ruido(h, w, 42/u, sem+1, 3) * 7)/u; dy = (ruido(h, w, 170/u, sem+2) * 17 + ruido(h, w, 42/u, sem+3, 3) * 7)/u
    torcer = lambda a: nd.map_coordinates(a.astype(float), [yy+dy, xx+dx], order=0, mode='constant')
    def area(pts, larg=0):
        im = Image.new('L', (w, h)); d = ImageDraw.Draw(im)
        d.line(t(pts), fill=1, width=int(larg/u), joint='curve') if larg else d.polygon(t(pts), fill=1)
        return torcer(np.array(im)) > .5
    nomes = list(dict.fromkeys(r[0] for r in regs)); idx = np.zeros((h, w), int); rel = np.zeros((h, w)); mata = np.zeros((h, w)); cor = np.zeros((h, w, 3))
    for n, rr, mm, c, pts in regs:
        a = area(pts); idx[a] = nomes.index(n)+1; rel[a] = rr; mata[a] = mm; cor[a] = rgb(c)
    terra0 = nd.binary_closing(idx > 0, iterations=int(26/u)) # fecha frestas entre regiões vizinhas
    for larg, pts in canais: terra0 &= ~area(pts, larg)
    terra = terra0
    # todo ponto conhecido precisa cair em terra firme
    longe = 0
    for q in pontos[nome]:
        px, py = (q[0]-x0)/u, (q[1]-y0)/u
        if not (0 <= px < w and 0 <= py < h): continue
        if not terra[int(py), int(px)]:
            longe += 1; terra = terra | (np.hypot(xx-px+dx*.6, yy-py+dy*.6) < 62/u)
    print(nome, (w, h), 'pontos na água, receberam ilhota:', longe)
    lab, nl = nd.label(terra); tam = nd.sum(terra, lab, range(1, nl+1)); terra &= np.isin(lab, [i+1 for i, s in enumerate(tam) if s*u*u > 4500])
    terra = nd.binary_fill_holes(terra) if not canais else terra | (nd.binary_fill_holes(terra) & ~nd.binary_opening(nd.binary_fill_holes(terra) & ~terra, iterations=int(20/u)))
    _, (iy, ix) = nd.distance_transform_edt(idx == 0, return_indices=True)
    idx = np.where(terra, idx[iy, ix], 0); rel = rel[iy, ix]; mata = mata[iy, ix]; cor = cor[iy, ix]
    lagos = np.zeros((h, w), bool); corl = np.zeros((h, w, 3))
    for c, larg, pts in agua: a = area(pts, larg) & terra; lagos |= a; corl[a] = rgb(c)
    for pts in ilhas: lagos &= ~area(pts)
    s = 1/u
    suave = lambda a, k: nd.gaussian_filter(a, (k*s, k*s) + ((0,) if a.ndim == 3 else ()))
    cor, rel, mata = suave(cor, 30), suave(rel, 45), suave(mata, 30)
    # altura: cristas nas montanhas, colinas no resto, degrau de falésia na costa
    d = nd.distance_transform_edt(terra)*u
    crista = 1-np.abs(ruido(h, w, 210/u, sem+5)); crista = np.clip(crista, -1.2, 1)
    alt = 24*ruido(h, w, 260/u, sem+6) + 120*rel**1.6*crista + 7*ruido(h, w, 40/u, sem+7, 3)
    alt += 70*np.clip(d/55, 0, 1); dl = nd.distance_transform_edt(~lagos)*u; alt = np.where(lagos, 0, alt*np.clip(dl/70, .25, 1)); alt = suave(alt, 5)
    gy, gx = np.gradient(alt, u); luz = (1 + gx*.9 + gy*.9)/np.sqrt(1+gx**2*2.2+gy**2*2.2); luz = np.clip(luz, .42, 1.42)
    # --- pergaminho e tinta: um tom só; o que distingue é o traço ---
    papel = 1 + .022*ruido(h, w, 12/u, sem+8, 2) + .035*ruido(h, w, 420/u, sem+9, 3) + .02*ruido(h, w, 90/u, sem+15, 3)
    PAPEL, MAR, TINTA = rgb('#e9d9b2'), rgb('#bda67a'), rgb('#38271a')
    im = PAPEL*(1+(luz-1)*.17)[..., None]*papel[..., None]
    prof = np.clip(nd.distance_transform_edt(lagos)*u, 0, 400)
    agua_im = MAR*1.06*papel[..., None]
    im = np.where(lagos[..., None], agua_im, im)
    ds = nd.distance_transform_edt(~terra)*u; ds2 = ds + 9*ruido(h, w, 160/u, sem+13, 3)
    mar = MAR*(papel*(1+.10*np.exp(-ds/150)))[..., None]
    im = np.where(terra[..., None], im, mar)
    # linhas de água acompanhando a costa, cada vez mais fracas
    tinta = np.zeros((h, w))
    for k, a in ((16, .62), (34, .48), (56, .37), (84, .28), (118, .21), (160, .15), (212, .10), (275, .07)): tinta = np.maximum(tinta, a*np.exp(-((ds2-k)/(1.1*u*.75+.8))**2)*~terra)
    for k, a in ((14, .5), (30, .34), (52, .22)): tinta = np.maximum(tinta, a*np.exp(-((prof-k)/(1.1*u*.7+.8))**2)*lagos)
    costa = ndimage_borda(terra, max(1, round(5/u))) | (nd.binary_dilation(lagos, iterations=max(1, round(3/u))) & ~lagos & terra)
    tinta = np.maximum(tinta, .85*suave(costa.astype(float), 2.2)*1.3)
    sombra = suave(np.roll(terra, (int(12*s), int(8*s)), (0, 1)).astype(float), 8)*~terra; tinta = np.maximum(tinta, .33*sombra)
    im = im*(1-np.clip(tinta, 0, .92))[..., None] + TINTA*np.clip(tinta, 0, .92)[..., None]
    # símbolos desenhados: montanhas, colinas e árvores
    S = 2; g = Image.fromarray(np.clip(im, 0, 255).astype('uint8')).resize((w*S, h*S), Image.BICUBIC); dr = ImageDraw.Draw(g)
    r = np.random.default_rng(sem+20); K = S/u; livre = nd.distance_transform_edt(terra & ~lagos)*u; itens = []
    def espalhar(passo, quando, tipo, tam):
        for yy0 in np.arange(0, h*u, passo*.8):
            for xx0 in np.arange(0, w*u, passo):
                X, Y = xx0+r.uniform(-.42, .42)*passo, yy0+r.uniform(-.36, .36)*passo; a, b = int(Y/u), int(X/u)
                if 0 <= a < h and 0 <= b < w and livre[a, b] > tam*.55 and quando(a, b): itens.append((Y, X, tipo, tam*r.uniform(.72, 1.25)))
    mz, mm = ruido(h, w, 300/u, sem+21, 3), ruido(h, w, 200/u, sem+22, 4)
    espalhar(118, lambda a, b: rel[a, b] > .46 and mz[a, b] > 1.15-1.9*rel[a, b], 'monte', 84)
    espalhar(135, lambda a, b: .24 < rel[a, b] <= .5 and mz[a, b] > .35, 'colina', 42)
    espalhar(38, lambda a, b: mata[a, b] > .08 and mm[a, b] > 1.05-1.25*mata[a, b], 'arvore', 25)
    tin = tuple(int(v) for v in TINTA); L = lambda p, e: dr.line([(x*K, y*K) for x, y in p], fill=tin, width=max(1, round(e*K)), joint='curve')
    tom = lambda Y, X, f=1: tuple(int(min(255, v*f)) for v in PAPEL*papel[min(h-1, int(Y/u)), min(w-1, int(X/u))])
    for Y, X, tipo, m in sorted(itens):
        if tipo == 'monte':
            alt_, la = m*r.uniform(.95, 1.25), m*.62; px = X+r.uniform(-.1, .1)*m
            esq = [(X-la, Y), (X-la*.62, Y-alt_*.38), (X-la*.36, Y-alt_*.58), (px, Y-alt_)]; dirr = [(px, Y-alt_), (X+la*.25, Y-alt_*.66), (X+la*.55, Y-alt_*.36), (X+la, Y)]
            dr.polygon([(x*K, y*K) for x, y in esq+dirr[1:]], fill=tom(Y, X, 1.04)); L(esq, 2.3); L(dirr, 3)
            for q in np.linspace(.12, .86, 6): # hachuras do lado da sombra
                bx, by = px+(X+la-px)*q, Y-alt_*(1-q)*.97; L([(bx, by), (bx-m*.07, by+alt_*.26*(1.15-q))], 1.5)
            L([(px, Y-alt_), (px-m*.05, Y-alt_*.7), (px+m*.05, Y-alt_*.5)], 1.4)
        elif tipo == 'colina':
            c = [(X+m*np.cos(k), Y-m*.55*np.sin(k)) for k in np.linspace(np.pi, 0, 9)]; L(c, 1.8); [L([(X+m*q, Y-m*.42*np.sqrt(1-q*q)), (X+m*(q-.06), Y-m*.1)], 1.2) for q in (.35, .55, .74)]
        else:
            L([(X, Y), (X, Y-m*.45)], 2); c = [(X+m*.42*np.cos(k)*(1+.12*np.sin(3*k)), Y-m*.78+m*.44*np.sin(k)) for k in np.linspace(0, 2*np.pi, 12)]
            dr.polygon([(x*K, y*K) for x, y in c], fill=tom(Y, X, .90)); L(c, 1.5); L([(X+m*.12, Y-m*.98), (X+m*.24, Y-m*.72), (X+m*.10, Y-m*.5)], 1.3)
    im = np.asarray(g.resize((w, h), Image.LANCZOS)).astype(float)
    # borda
    bx = np.minimum(np.minimum(xx, w-xx), np.minimum(yy, h-yy))*u; k = np.clip(bx/240, 0, 1)[..., None]; im = im*k+MAR*(1-k) # some na cor do mar, sem emenda
    return dict(nome=nome, im=im, terra=terra, idx=idx, nomes=nomes, x0=x0, y0=y0, u=u, w=w, h=h)
def ndimage_borda(a, n): return a & ~nd.binary_erosion(a, iterations=n)

def tracar(a, c, tol):
    a = nd.gaussian_filter(np.pad(a.astype(float), 1), 1.1); d = ''
    for q in measure.find_contours(a, .5):
        if len(q) < 14: continue
        q = measure.approximate_polygon(q, tol)
        if len(q) < 4: continue
        d += 'M' + 'L'.join(f'{round(c["x0"]+(p[1]-.5)*c["u"])} {round(c["y0"]+(p[0]-.5)*c["u"])}' for p in q[:-1]) + 'Z'
    return d

def divisas(c):
    # só os trechos em que duas regiões se encontram (o resto do contorno já é costa)
    d = ''
    for i in range(1, len(c['nomes'])+1):
        outra = nd.binary_dilation((c['idx'] > i), iterations=3)
        for q in measure.find_contours(nd.gaussian_filter((c['idx'] == i).astype(float), 1.1), .5):
            q = q[::3]; seg = []
            for a, b in list(q)+[(-1, -1)]:
                if a >= 0 and outra[min(c['h']-1, int(round(a))), min(c['w']-1, int(round(b)))]: seg.append((b, a)); continue
                if len(seg) > 4: d += 'M'+'L'.join(f'{round(c["x0"]+(x+.5)*c["u"])} {round(c["y0"]+(y+.5)*c["u"])}' for x, y in seg)
                seg = []
    return d

def arvore(c, x, y, R, tronco, copa):
    # Árvore dourada vista como símbolo: brilho, tronco e galhos em desenho próprio
    S = 3; px, py, r = (x-c['x0'])/c['u'], (y-c['y0'])/c['u'], R/c['u']; yy, xx = np.mgrid[0:c['h'], 0:c['w']]
    g = np.exp(-(((xx-px)/r)**2+((yy-py+r*.35)/r)**2)*1.5)[..., None]; c['im'] = c['im']*(1-.42*g)+rgb(copa)*.42*g
    im = Image.new('L', (c['w']*S, c['h']*S)); dr = ImageDraw.Draw(im); rn = np.random.default_rng(7)
    def galho(ax, ay, ang, comp, esp, n):
        bx, by = ax+np.cos(ang)*comp, ay+np.sin(ang)*comp; dr.line([(ax*S, ay*S), (bx*S, by*S)], fill=255, width=max(1, int(esp*S)))
        if n: [galho(bx, by, ang+k+rn.normal(0, .1), comp*.74, esp*.62, n-1) for k in (-.62, -.12, .42)]
    galho(px, py+r*.5, -np.pi/2, r*.5, r*.13, 5)
    m = np.array(im.resize((c['w'], c['h']), Image.LANCZOS))[..., None]/255; halo = nd.gaussian_filter(m[..., 0], 2)[..., None]
    c['im'] = c['im']*(1-.55*np.clip(halo*2, 0, 1))+rgb(CLARO)*.55*np.clip(halo*2, 0, 1); c['im'] = c['im']*(1-m)+rgb(tronco)*m

saidas = {}
FUNDO, TINTA_, CLARO = '#bda67a', '#38271a', '#f6ebcb'
TAREFAS = [('superficie', F.SUP, F.SUP_AGUA, F.SUP_ILHAS, F.SUP_CANAL, 3.6, 11, [(4500, 3560, 330), (5670, 1010, 150)]),
           ('subterraneo', F.UND, F.UND_AGUA, [], [], 4, 41, []), ('dlc', F.DLC, F.DLC_AGUA, [], [], 2.8, 71, [(2690, 2230, 190)])]
def fazer(a):
    c = camada(*a[:6], FUNDO, a[6])
    for x, y, R in a[7]: arvore(c, x, y, R, TINTA_, CLARO)
    return c
from multiprocessing import Pool
with Pool(3) as p: feitas = p.map(fazer, TAREFAS)
for c in feitas:
    f = f'terreno-{c["nome"]}.webp'; Image.fromarray(np.clip(c['im'], 0, 255).astype('uint8')).save(f'{saida}/{f}', quality=58, method=6)
    regs = []
    for i, n in enumerate(c['nomes']):
        a = c['idx'] == i+1; lab, nl = nd.label(a)
        if not nl: continue
        maior = lab == 1+np.argmax(nd.sum(a, lab, range(1, nl+1))); dd = nd.distance_transform_edt(maior); cy, cx = np.unravel_index(np.argmax(dd), dd.shape)
        regs.append(dict(nome=n, path=tracar(a, c, .9), x=round(c['x0']+cx*c['u']), y=round(c['y0']+cy*c['u'])))
    saidas[c['nome']] = dict(contorno=tracar(c['terra'], c, .55), divisas=divisas(c), regioes=regs, terreno=dict(arquivo=f, x=c['x0'], y=c['y0'], largura=c['w']*c['u'], altura=c['h']*c['u']))
    print(f, os.path.getsize(f'{saida}/{f}')//1024, 'KB; contorno', len(saidas[c['nome']]['contorno'])//1024, 'KB')
json.dump(saidas, open(f'{saida}/mapa-formas.json', 'w'), ensure_ascii=False)
