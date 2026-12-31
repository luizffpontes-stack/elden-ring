# Gera o relevo (WebP) e os contornos (mapa-formas.json) a partir de formas.py. Precisa de numpy, scipy, pillow e scikit-image.
# Uso: python3 ferramentas/pintar_mapa.py <pontos.json> <pasta de saída>
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.spatial import cKDTree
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

CLAREZA = dict(grama=.98, trigo=1.0, pantano=.95, vulcao=.82, podre=.88, neve=1.0, pedra=1.0, mata=.88, gruta=.92)
def textura(bio, peso, xx, yy, u, sem):
    # quanto de tinta cada pixel recebe; tudo em unidades do mundo, para o traço ter o mesmo tamanho nas três camadas
    h, w = xx.shape; r = np.random.default_rng(sem+50); t = np.zeros((h, w)); on = peso > .02; X, Y = xx*u, yy*u
    wx, wy = ruido(h, w, 130/u, sem+51, 3)*9, ruido(h, w, 130/u, sem+52, 3)*9
    def fio(sy, sx, corte): # fiapos: ruído esticado numa direção
        a = nd.gaussian_filter(r.standard_normal((h, w)), (sy/u, sx/u)); return np.clip(a/a.std()-corte, 0, 1.2)
    def celulas(passo, k=2):
        g = np.mgrid[0:h*u+passo:passo, 0:w*u+passo:passo].reshape(2, -1).T; g = g+r.uniform(-.46, .46, g.shape)*passo
        d = np.full((k, h, w), 1e3); d[:, on] = cKDTree(g).query(np.c_[(Y+wy)[on], (X+wx)[on]], k=k, workers=-1)[0].T; return d
    if bio == 'grama': t = .34*fio(9, 1.6, .7)+.10*fio(3, 3, .9)
    elif bio == 'trigo':
        s = np.abs(np.sin((Y+X*.35+wy*3.2)/7.5)); t = .30*np.clip(s-.80, 0, .2)*5*np.clip(ruido(h, w, 190/u, sem+53, 3)*.6+.55, 0, 1)+.10*fio(3, 6, .8)
    elif bio == 'pantano': t = .34*fio(1.7, 17, .75)
    elif bio == 'vulcao':
        a, b = celulas(62); c, d = celulas(24); t = .62*np.exp(-((b-a)/3.2)**2)+.22*np.exp(-((d-c)/2.2)**2)
    elif bio == 'podre':
        a = celulas(34, 1)[0]; t = .40*np.exp(-((a-9)/2.6)**2)+.20*(a < 7)+.12*np.clip(ruido(h, w, 60/u, sem+54, 3), 0, 1.5)
    elif bio == 'neve': t = .16*fio(3, 34, 1.0)+.10*np.clip(ruido(h, w, 150/u, sem+55, 2)-.4, 0, 1)
    elif bio == 'pedra':
        fil = np.floor((Y+wy*.35)/24); lin = np.abs(((Y+wy*.35)/24) % 1-.5)*24; col = np.abs((((X+wx*.35)/46+(fil % 2)*.5) % 1)-.5)*46
        t = .42*np.maximum(np.exp(-((12-lin)/1.7)**2), np.exp(-((23-col)/1.7)**2))*np.clip(ruido(h, w, 110/u, sem+56, 3)*.5+.75, .15, 1)
    elif bio == 'mata':
        a, b = celulas(27); t = .46*np.exp(-((b-a)/3.4)**2)+.14*np.clip(a/14, 0, 1)
    elif bio == 'gruta':
        f = (ruido(h, w, 230/u, sem+57, 3)*3.2) % 1; gy, gx = np.gradient(ruido(h, w, 230/u, sem+57, 3)*3.2, u); t = .42*np.exp(-(np.minimum(f, 1-f)/(np.hypot(gx, gy)*2.2+1e-4))**2)+.10*fio(3, 3, 1.1)
    return np.clip(t, 0, .7)*peso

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
    # --- terra pintada em tons apagados, mar escuro com gravura clara ---
    MAR, TINTA, OSSO = rgb('#2b2c28'), rgb('#1d1812'), rgb('#cdc19a')
    cinza = cor.mean(2, keepdims=True); base = (cor*.46+cinza*.54)*.90*np.array([1.03, 1.0, .92])
    n1, n2, n3 = ruido(h, w, 240/u, sem+8, 5), ruido(h, w, 60/u, sem+9, 4), ruido(h, w, 14/u, sem+15, 3)
    seco = np.clip(.30+.26*n1+.16*n2+.16*np.clip(alt/160-.4, -1, 1), 0, .78)[..., None] # manchas de terra clara
    im = base*(1-seco)+(OSSO*.62+base*.38)*seco
    sulco = np.clip(np.abs(ruido(h, w, 95/u, sem+16, 5)), 0, 1); dob = np.gradient(suave(120*rel*(1-sulco)+26*(1-sulco), 3), u); rug = np.clip(1+(dob[0]+dob[1])*(.30+.45*rel), .68, 1.24) # dobras do terreno
    im = im*(np.clip(1+(luz-1)*(.34+.30*rel), .62, 1.25)*rug*(1+.05*n2+.045*n3))[..., None]
    bio = np.zeros((h, w), int); tipos = list(CLAREZA); firme = np.zeros((h, w)); claro = np.zeros((h, w)); soma = np.zeros((h, w))
    for i, n in enumerate(nomes): bio[idx == i+1] = tipos.index(F.BIOMA[n])+1
    for i, tp in enumerate(tipos):
        if not (bio == i+1).any(): continue
        pz = suave((bio == i+1).astype(float), 22); pz = np.clip(pz*1.6-.3+.12*ruido(h, w, 45/u, sem+60+i, 3)*(pz > .05)*(pz < .95), 0, 1)
        firme += textura(tp, pz, xx, yy, u, sem+70+i); claro += CLAREZA[tp]*pz; soma += pz
    chao = np.where(soma > .05, claro/np.maximum(soma, .05), .95); im = im*chao[..., None]
    firme = np.clip(firme, 0, .7)*.55; im = im*(1-firme)[..., None]+TINTA*firme[..., None]
    # mata fechada: chão escurecido onde as copas vão ficar
    r = np.random.default_rng(sem+20); mm = ruido(h, w, 200/u, sem+22, 4); mz = ruido(h, w, 300/u, sem+21, 3)
    fechada = (mata > .08) & (mm > 1.5-1.35*mata)
    for pts in getattr(F, 'MATAS', {}).get(nome, []): fechada |= area(pts) & (mm > -1.5)
    fechada &= terra & ~lagos & ~np.isin(bio, [tipos.index('podre')+1, tipos.index('vulcao')+1]); fs = suave(fechada.astype(float), 9)[..., None]
    MATO = np.where((bio == tipos.index('neve')+1)[..., None], rgb('#7d8785'), rgb('#3f4633')); im = im*(1-.72*fs)+MATO*(.9+.1*n3[..., None])*.72*fs
    # falésia: barranco claro na beira, aresta escura e queda na água
    beira = np.exp(-((d-13)/9)**2)*terra; im = im*(1-.42*beira[..., None])+rgb('#a08f6b')*(.75+.25*np.abs(n3))[..., None]*.42*beira[..., None]
    prof = np.clip(nd.distance_transform_edt(lagos)*u, 0, 400); ds = nd.distance_transform_edt(~terra)*u; ds2 = ds+9*ruido(h, w, 160/u, sem+13, 3)
    def agua_(fundo_, dist, claro_): # água com linhas gravadas acompanhando a margem
        a = fundo_*(1+.10*n1+.05*n2)[..., None]; k = np.zeros((h, w))
        for q, f_ in ((15, .55), (32, .42), (54, .32), (82, .24), (116, .18), (158, .13), (212, .09), (276, .06)): k = np.maximum(k, f_*np.exp(-((dist-q)/(1.1*u*.6+.8))**2))
        return a*(1-k)[..., None]+claro_*k[..., None]
    fibra = nd.gaussian_filter(np.random.default_rng(sem+90).standard_normal((h, w)), (.5, 7)); onda = np.clip(fibra/fibra.std()-1.2, 0, 1)*.10
    lago = agua_(corl*.34+rgb('#46565b')*.66, prof, rgb('#9fb0ad')); mar = agua_(MAR, ds2, rgb('#7d7863'))
    mar = mar*(1-onda)[..., None]+rgb('#7d7863')*onda[..., None]; mar = mar+np.array([34, 30, 20])*np.exp(-ds/26)[..., None]
    im = np.where(lagos[..., None], lago, im); im = np.where(terra[..., None], im, mar)
    sombra = suave(np.roll(terra, (int(14*s), int(9*s)), (0, 1)).astype(float), 8)*~terra
    costa = ndimage_borda(terra, max(1, round(4/u))) | (nd.binary_dilation(lagos, iterations=max(1, round(4/u))) & ~lagos & terra)
    tinta = np.maximum(.85*suave(costa.astype(float), 2)*1.25, .5*sombra); im = im*(1-np.clip(tinta, 0, .92))[..., None]+TINTA*np.clip(tinta, 0, .92)[..., None]
    # desenhos miúdos, em dobro para ficarem lisos
    S = 2; im8 = np.clip(im, 0, 255); g = Image.fromarray(im8.astype('uint8')).resize((w*S, h*S), Image.BICUBIC); dr = ImageDraw.Draw(g); K = S/u; itens = []
    for pts in getattr(F, 'ESTRADAS', {}).get(nome, []): # estrada: traço claro com beira escura
        q = np.array(t(pts)); c = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); k = np.arange(0, c[-1], 2.5); X, Y = np.interp(k, c, q[:, 0]), np.interp(k, c, q[:, 1])
        X, Y = nd.gaussian_filter1d(X, 5, mode='nearest')+nd.gaussian_filter1d(r.standard_normal(len(k)), 6)*7, nd.gaussian_filter1d(Y, 5, mode='nearest')+nd.gaussian_filter1d(r.standard_normal(len(k)), 6)*7
        l_ = [(x*S, y*S) for x, y in zip(X, Y)]; dr.line(l_, fill=(74, 64, 44), width=round(15*K), joint='curve'); dr.line(l_, fill=(196, 183, 143), width=round(9*K), joint='curve')
    livre = nd.distance_transform_edt(terra & ~lagos)*u
    def espalhar(passo, quando, tipo, tam):
        for yy0 in np.arange(0, h*u, passo*.8):
            for xx0 in np.arange(0, w*u, passo):
                X, Y = xx0+r.uniform(-.42, .42)*passo, yy0+r.uniform(-.36, .36)*passo; a, b = int(Y/u), int(X/u)
                if 0 <= a < h and 0 <= b < w and livre[a, b] > tam*.55 and quando(a, b): itens.append((Y, X, tipo, tam*r.uniform(.72, 1.25)))
    e = lambda *q: np.isin(bio, [tipos.index(k)+1 for k in q]); N, G, P_, V, M = e('neve'), e('grama', 'trigo'), e('pedra'), e('podre', 'vulcao'), e('pantano')
    espalhar(23, lambda a, b: fechada[a, b], 'copa', 23)
    espalhar(80, lambda a, b: mata[a, b] > .05 and not fechada[a, b] and not V[a, b] and mm[a, b] > -.2, 'copa', 20)
    espalhar(92, lambda a, b: rel[a, b] > .5 and mz[a, b] > .9-1.6*rel[a, b], 'pico', 78)
    espalhar(74, lambda a, b: G[a, b] and mm[a, b] < .5, 'tufo', 13); espalhar(66, lambda a, b: M[a, b] and mm[a, b] < .7, 'junco', 15)
    espalhar(165, lambda a, b: P_[a, b], 'ruina', 34); espalhar(90, lambda a, b: V[a, b] and mm[a, b] > -.2, 'seca', 27)
    tin = tuple(int(v) for v in TINTA); L = lambda p, e, c=tin: dr.line([(x*K, y*K) for x, y in p], fill=c, width=max(1, round(e*K)), joint='curve')
    tom = lambda Y, X, f=1: tuple(int(min(255, v*f)) for v in im8[min(h-1, int(Y/u)), min(w-1, int(X/u))])
    def bola(X, Y, m, sy, c): dr.ellipse([(X-m)*K, (Y-m*sy)*K, (X+m)*K, (Y+m*sy)*K], fill=c)
    for Y, X, tipo, m in sorted(itens):
        if tipo == 'copa':
            nv = N[min(h-1, int(Y/u)), min(w-1, int(X/u))]; q = r.uniform(.82, 1.15); v = np.array([112, 122, 118] if nv else [70, 78, 54])*q; c = lambda f: tuple(int(k*f) for k in v)
            if nv: dr.polygon([(x*K, y*K) for x, y in [(X-m*.34, Y), (X, Y-m*1.05), (X+m*.34, Y)]], fill=c(.62)); dr.polygon([(x*K, y*K) for x, y in [(X-m*.34, Y), (X, Y-m*1.05), (X+m*.02, Y)]], fill=c(1.1))
            else: bola(X+m*.10, Y+m*.10, m*.52, .85, (32, 35, 24)); bola(X, Y, m*.48, .86, c(.80)); bola(X-m*.13, Y-m*.13, m*.28, .85, c(1.18))
        elif tipo == 'pico': # crista vista de cima: face clara, face escura, sem contorno de triângulo
            a_ = m*r.uniform(.6, .9); px = X+r.uniform(-.12, .12)*m; pe = [(X-m*.62, Y), (X-m*.3, Y+m*.05), (px+m*.03, Y-m*.02)]; pd_ = [(px+m*.03, Y-m*.02), (X+m*.3, Y+m*.07), (X+m*.66, Y)]
            esq = [(X-m*.62, Y), (X-m*.38, Y-a_*.36), (X-m*.2, Y-a_*.55), (px, Y-a_)]; dirr = [(px, Y-a_), (X+m*.2, Y-a_*.62), (X+m*.4, Y-a_*.34), (X+m*.66, Y)]; veio = [(px, Y-a_), (px+m*.07, Y-a_*.66), (px-m*.04, Y-a_*.34), (px+m*.03, Y-m*.02)]
            dr.polygon([(x*K, y*K) for x, y in esq+veio[1:]+pe[::-1][1:]], fill=tom(Y, X, 1.12)); dr.polygon([(x*K, y*K) for x, y in veio[::-1]+dirr[1:]+pd_[::-1][1:]], fill=tom(Y, X, .74))
            for q in np.linspace(.2, .85, 5): bx, by = px+(X+m*.6-px)*q, Y-a_*(1-q)*.92; L([(bx, by), (bx-m*.05, by+a_*.24*(1.1-q))], 1.2, tom(Y, X, .42))
            L(dirr[:3], 1.5, tom(Y, X, .35)); L(veio, 1.3, tom(Y, X, .4)); L(esq[1:], 1.2, tom(Y, X, .5))
        elif tipo == 'tufo': [L([(X+m*q*.4, Y), (X+m*q, Y-m*(1-abs(q)*.5))], 1.1, tom(Y, X, .55)) for q in (-.45, 0, .45)]
        elif tipo == 'junco': [L([(X+m*q, Y), (X+m*(q+.08), Y-m*k)], 1.2, tom(Y, X, .5)) for q, k in ((-.35, .7), (0, 1.1), (.35, .85))]
        elif tipo == 'ruina':
            for q, a_ in ((-.42, .95), (-.05, .6), (.32, 1.15)):
                c = [(X+m*q, Y), (X+m*q, Y-m*a_), (X+m*(q+.10), Y-m*(a_+.10)), (X+m*(q+.22), Y-m*(a_-.04)), (X+m*(q+.22), Y)]
                dr.polygon([(x*K, y*K) for x, y in c], fill=tom(Y, X, 1.25)); L(c, 1.3, tom(Y, X, .35)); L([(X+m*(q+.16), Y-m*.1), (X+m*(q+.16), Y-m*(a_-.15))], 2.2, tom(Y, X, .6))
        elif tipo == 'seca':
            for p_ in ([(0, 0), (.03, -.5), (-.04, -1)], [(.02, -.45), (.34, -.85)], [(.02, -.6), (-.32, -.92)], [(.2, -.67), (.22, -.98)]): L([(X+m*x, Y+m*y) for x, y in p_], 1.6, tom(Y, X, .4))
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
FUNDO, TINTA_, CLARO = '#2b2c28', '#e9cf7a', '#6b5420'
TAREFAS = [('superficie', F.SUP, F.SUP_AGUA, F.SUP_ILHAS, F.SUP_CANAL, 3.6, 11, [(4500, 3560, 330), (5670, 1010, 150)]),
           ('subterraneo', F.UND, F.UND_AGUA, [], [], 4, 41, []), ('dlc', F.DLC, F.DLC_AGUA, [], [], 2.8, 71, [(2690, 2230, 190)])]
def fazer(a):
    c = camada(*a[:6], FUNDO, a[6])
    for x, y, R in a[7]: arvore(c, x, y, R, TINTA_, CLARO)
    return c
from multiprocessing import Pool
with Pool(3) as p: feitas = p.map(fazer, TAREFAS)
for c in feitas:
    f = f'terreno-{c["nome"]}.webp'; Image.fromarray(np.clip(c['im'], 0, 255).astype('uint8')).save(f'{saida}/{f}', quality=60, method=6)
    regs = []
    for i, n in enumerate(c['nomes']):
        a = c['idx'] == i+1; lab, nl = nd.label(a)
        if not nl: continue
        maior = lab == 1+np.argmax(nd.sum(a, lab, range(1, nl+1))); dd = nd.distance_transform_edt(maior); cy, cx = np.unravel_index(np.argmax(dd), dd.shape)
        regs.append(dict(nome=n, bioma=F.BIOMA[n], path=tracar(a, c, .9), x=round(c['x0']+cx*c['u']), y=round(c['y0']+cy*c['u'])))
    saidas[c['nome']] = dict(contorno=tracar(c['terra'], c, .55), divisas=divisas(c), regioes=regs, terreno=dict(arquivo=f, x=c['x0'], y=c['y0'], largura=c['w']*c['u'], altura=c['h']*c['u']))
    print(f, os.path.getsize(f'{saida}/{f}')//1024, 'KB; contorno', len(saidas[c['nome']]['contorno'])//1024, 'KB')
json.dump(saidas, open(f'{saida}/mapa-formas.json', 'w'), ensure_ascii=False)
