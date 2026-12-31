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
    # --- platôs planos separados por falésias a nanquim, mar escuro gravado na horizontal ---
    MAR, TINTA, OSSO, PALIDO = rgb('#3f433f'), rgb('#1b1610'), rgb('#bdb08f'), rgb('#98a077')
    cinza = cor.mean(2, keepdims=True); base = (cor*.50+cinza*.50)*.92*np.array([1.09, 1.06, .90])
    n1, n2, n3 = ruido(h, w, 240/u, sem+8, 5), ruido(h, w, 60/u, sem+9, 4), ruido(h, w, 13/u, sem+15, 3)
    P0, P1 = np.zeros((h, w)), np.zeros((h, w))
    for tipo_, pts in getattr(F, 'PLACAS', {}).get(nome, []): (P1 if tipo_ else P0)[area(pts)] = 1
    tem = P0+P1 > 0; ps = suave(tem.astype(float), 9)
    H = suave(1.0*ruido(h, w, 400/u, sem+30, 5)*(1-.6*ps)+.16*n2+1.5*ps, 3)+.03*n3; k_ = .85+1.0*rel; Hk = H*k_
    nivel = np.floor(Hk); fr = Hk-nivel; gy, gx = np.gradient(Hk); inc = np.hypot(gx, gy)+1e-4
    acima, abaixo = fr/inc*u, (1-fr)/inc*u # distância até a beira, para quem está em cima e embaixo dela
    quebra = np.clip(ruido(h, w, 75/u, sem+31, 3)*.55+.75, .12, 1)
    muda = lambda s_, q: np.random.default_rng(s_).random(64)[(q.astype(int)+32) % 64] # tom sorteado por degrau
    claro_ = np.clip(.16+.20*nivel/k_+.30*muda(sem+32, nivel)+.10*n1, 0, .70)*(1-suave(P1, 6)); claro_ = np.maximum(claro_, .97*suave(P0, 4))
    verde_ = np.maximum(.80*suave(P1, 4), np.clip(.25*n1+.35*muda(sem+33, nivel)-.10, 0, .5)*(1-suave(P0, 4)))
    frio = np.isin(idx, [nomes.index(n)+1 for n in nomes if F.BIOMA[n] in ('podre', 'vulcao')]); verde_ = verde_*(1-suave(frio.astype(float), 25)*.9); claro_ = claro_*(1-suave(frio.astype(float), 25)*.55)
    im = base*(1-claro_[..., None])+(OSSO*1.02+base*.06)*claro_[..., None]; im = im*(1-verde_[..., None])+(PALIDO*.92+base*.20)*verde_[..., None]
    im = im*(np.clip(1+(luz-1)*(.13+.16*rel), .8, 1.14)*(1+.035*n2+.050*n3))[..., None]
    pe = np.exp(-abaixo/15)*quebra; im = im*(1-.46*pe[..., None])+rgb('#4d3622')*.46*pe[..., None] # sombra parda ao pé da falésia
    topo = np.exp(-((acima-5)/4)**2)*quebra; im = im*(1+.13*topo[..., None])
    bio = np.zeros((h, w), int); tipos = list(CLAREZA); firme = np.zeros((h, w)); soma = np.zeros((h, w))
    for i, n in enumerate(nomes): bio[idx == i+1] = tipos.index(F.BIOMA[n])+1
    for i, tp in enumerate(tipos):
        if (bio == i+1).any(): firme += textura(tp, suave((bio == i+1).astype(float), 22), xx, yy, u, sem+70+i)
    pod = suave((bio == tipos.index('podre')+1).astype(float), 30)*np.clip(.22+.12*n2+.14*n1, .05, .42); im = im*(1-pod[..., None])+rgb('#33211a')*(1+.12*n3)[..., None]*pod[..., None]
    im = im*1.10
    firme = np.clip(firme, 0, .7)*.18; im = im*(1-firme)[..., None]+TINTA*firme[..., None]
    fina = Hk*3; fg = np.hypot(*np.gradient(fina))+1e-4; fina = np.abs(fina-np.round(fina))/fg*u # curvas finas, falhadas
    risco = .40*np.exp(-(fina/1.5)**2)*(ruido(h, w, 34/u, sem+34, 2) > .35)+.78*np.exp(-(np.minimum(acima, abaixo)/2.1)**2)*quebra
    # mata fechada: mancha escura e fria
    r = np.random.default_rng(sem+20); mm = ruido(h, w, 200/u, sem+22, 4)
    fechada = (mata > .08) & (mm > 1.75-1.35*mata) & ~np.isin(idx, [nomes.index(n)+1 for n in nomes if n in ('Limgrave', 'Weeping Peninsula')])
    for pts in getattr(F, 'MATAS', {}).get(nome, []): fechada |= area(pts)
    fechada &= terra & ~lagos & ~np.isin(bio, [tipos.index('podre')+1, tipos.index('vulcao')+1]); fs = np.clip(suave(fechada.astype(float), 7)*(1+.22*n3+.12*n2), 0, 1)[..., None]
    MATO = np.where((bio == tipos.index('neve')+1)[..., None], rgb('#6f7a79'), rgb('#38422f')); im = im*(1-.80*fs)+MATO*(.95+.16*n3+.10*n2)[..., None]*.80*fs; risco = risco*(1-.6*fs[..., 0])
    # beira da costa: barranco pardo, riscado
    beira = np.exp(-(np.clip(d-4, 0, None)/(17+5*n2))**2)*terra; im = im*(1-.55*beira[..., None])+rgb('#8a6b4c')*(.80+.22*np.abs(n3))[..., None]*.55*beira[..., None]
    risco = np.maximum(risco, .55*np.exp(-((d-20-7*n2)/1.9)**2)*(n1 > -.6)); im = im*(1-np.clip(risco, 0, .85)*terra)[..., None]+TINTA*(np.clip(risco, 0, .85)*terra)[..., None]
    prof = np.clip(nd.distance_transform_edt(lagos)*u, 0, 400); ds = nd.distance_transform_edt(~terra)*u
    fibra = nd.gaussian_filter(np.random.default_rng(sem+90).standard_normal((h, w)), (.55, 11)); fibra /= fibra.std() # gravura horizontal
    vaga = suave(ruido(h, w, 620/u, sem+35, 3), 10)*4.2; vg = np.hypot(*np.gradient(vaga))+1e-4; vaga = np.abs(vaga-np.round(vaga))/vg*u
    mar = MAR*(1+.05*n1+.045*fibra)[..., None]; q = (.20*np.exp(-(vaga/2.4)**2)*np.clip(n1*.8, 0, 1))[..., None]; mar = mar*(1-q)+rgb('#23251f')*q # mar calmo: quem aparece é a terra e os pinos
    raso = np.exp(-(ds/(38+9*n2.clip(-1.5, 1.5)))**2)[..., None]; mar = mar*(1-.72*raso)+rgb('#76807d')*(1+.10*fibra)[..., None]*.72*raso
    q = (.45*np.exp(-((ds-17-3*n2)/1.8)**2)+.28*np.exp(-((ds-31-5*n2)/1.8)**2))[..., None]; mar = mar*(1-q)+TINTA*q
    lago = (corl*.22+rgb('#56625f')*.78)*(1+.06*n2+.07*fibra)[..., None]; q = (.40*np.exp(-((prof-9)/2)**2)+.22*np.exp(-((prof-20-3*n2)/1.8)**2))[..., None]; lago = lago*(1-q)+rgb('#26303a')*q
    im = np.where(lagos[..., None], lago, im); im = np.where(terra[..., None], im, mar)
    costa = ndimage_borda(terra, max(1, round(3.5/u))) | (nd.binary_dilation(lagos, iterations=max(1, round(3.5/u))) & ~lagos & terra)
    tinta = np.clip(.95*suave(costa.astype(float), 1.8), 0, .9); im = im*(1-tinta)[..., None]+TINTA*tinta[..., None]
    # --- estradas, construções e árvores, em dobro para ficarem lisas ---
    S = 2; im8 = np.clip(im, 0, 255); g = Image.fromarray(im8.astype('uint8')).resize((w*S, h*S), Image.BICUBIC); dr = ImageDraw.Draw(g); K = S/u; itens = []
    tin = tuple(int(v) for v in TINTA); L = lambda p, e, c=tin: dr.line([(x*K, y*K) for x, y in p], fill=c, width=max(1, round(e*K)), joint='curve')
    tom = lambda Y, X, f=1: tuple(int(min(255, v*f)) for v in im8[min(h-1, int(Y/u)), min(w-1, int(X/u))])
    Q = lambda p, c: dr.polygon([(x*K, y*K) for x, y in p], fill=c)
    def bola(X, Y, m, sy, c): dr.ellipse([(X-m)*K, (Y-m*sy)*K, (X+m)*K, (Y+m*sy)*K], fill=c)
    def caminho(pts, tremor):
        q = np.array(t(pts))*u; c = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); k = np.arange(0, c[-1], 8); X, Y = np.interp(k, c, q[:, 0]), np.interp(k, c, q[:, 1])
        tr = lambda: nd.gaussian_filter1d(r.standard_normal(len(k)), 6)*tremor
        return list(zip(nd.gaussian_filter1d(X, 6, mode='nearest')+tr(), nd.gaussian_filter1d(Y, 6, mode='nearest')+tr()))
    for pts in getattr(F, 'ESTRADAS', {}).get(nome, []): p = caminho(pts, 26); L(p, 21, (70, 58, 40)); L(p, 15, (171, 157, 124)); L(p, 7, (187, 174, 142))
    for pts in getattr(F, 'PONTES', {}).get(nome, []):
        p = caminho(pts, 0); grosso = 34 if pts is F.PONTES[nome][0] else 17 if pts is F.PONTES[nome][1] else 7
        L(p, grosso+8, (40, 33, 24)); L(p, grosso, (176, 164, 138)); L(p, grosso*.45, (196, 186, 160))
        for a, b in zip(p[::3], p[1::3]):
            n_ = np.array([-(b[1]-a[1]), b[0]-a[0]]); n_ = n_/(np.hypot(*n_)+1e-6)*grosso*.5; L([(a[0]-n_[0], a[1]-n_[1]), (a[0]+n_[0], a[1]+n_[1])], 1.4, (92, 80, 60))
    livre = nd.distance_transform_edt(terra & ~lagos)*u
    def espalhar(passo, quando, tipo, tam):
        for yy0 in np.arange(0, h*u, passo*.8):
            for xx0 in np.arange(0, w*u, passo):
                X, Y = xx0+r.uniform(-.42, .42)*passo, yy0+r.uniform(-.36, .36)*passo; a, b = int(Y/u), int(X/u)
                if 0 <= a < h and 0 <= b < w and livre[a, b] > tam*.55 and quando(a, b): itens.append((Y, X, tipo, tam*r.uniform(.72, 1.25)))
    e = lambda *q: np.isin(bio, [tipos.index(k)+1 for k in q]); N, P_, V = e('neve'), e('pedra'), e('podre', 'vulcao')
    espalhar(17, lambda a, b: fechada[a, b], 'copa', 15)
    espalhar(46, lambda a, b: mata[a, b] > .05 and not fechada[a, b] and not V[a, b] and mm[a, b] > .55 and n2[a, b] > 0, 'moita', 15)
    espalhar(150, lambda a, b: P_[a, b], 'casa', 26); espalhar(330, lambda a, b: not V[a, b] and not fechada[a, b], 'casa', 17); espalhar(95, lambda a, b: V[a, b] and mm[a, b] > .1, 'seca', 24)
    for m_, x, y, tam, ang in getattr(F, 'MARCOS', {}).get(nome, []): itens.append((y-y0+(tam*.3 if m_ == 'arvore' else 0), x-x0, (m_, ang), tam))
    for Y, X, tipo, m in sorted(itens, key=lambda q: q[0]):
        if type(tipo) is tuple:
            tipo, ang = tipo; ca, sa = np.cos(np.radians(ang)), np.sin(np.radians(ang)); R_ = lambda l: [(X+(x*ca-y*sa)*m, Y+(x*sa+y*ca)*m) for x, y in l]
            PED, PEC, PES = (150, 132, 104), (182, 166, 136), (96, 80, 60); ret = lambda x0_, y0_, x1_, y1_: [(x0_, y0_), (x1_, y0_), (x1_, y1_), (x0_, y1_), (x0_, y0_)]
            if tipo in ('castelo', 'forte'):
                Q([(x+m*.05, y+m*.07) for x, y in R_(ret(-.36, -.52, .36, .52))], (38, 30, 22)); Q(R_(ret(-.36, -.52, .36, .52)), PED); L(R_(ret(-.36, -.52, .36, .52)), 3); L(R_(ret(-.30, -.46, .30, .46)), 1.6, PES)
                if tipo == 'castelo':
                    for a in (ret(-.22, -.36, .06, -.10), ret(-.14, -.02, .22, .18), ret(-.24, .24, .02, .40), ret(.10, -.34, .24, -.16), ret(.08, .26, .24, .40)): Q(R_(a), PEC); L(R_(a), 1.8); L(R_([((a[0][0]+a[1][0])/2, a[0][1]), ((a[0][0]+a[1][0])/2, a[2][1])]), 1.2, PES)
                for a in ((-.36, -.52), (.36, -.52), (.36, .52), (-.36, .52), (-.36, 0), (.36, 0)): (x, y), = R_([a]); bola(x, y, m*.085, 1, tin); bola(x, y, m*.066, 1, PEC); bola(x, y, m*.03, 1, PES)
            elif tipo == 'torre': bola(X, Y, m, 1, tin); bola(X, Y, m*.82, 1, PED); bola(X, Y, m*.55, 1, PES); bola(X, Y, m*.32, 1, PEC)
            elif tipo == 'anfiteatro':
                for q, c in ((1, tin), (.93, PED), (.72, PES), (.66, PEC), (.42, PES), (.36, PED)): dr.pieslice([(X-m*q)*K, (Y-m*q*.8)*K, (X+m*q)*K, (Y+m*q*.8)*K], -15, 195, fill=c)
            elif tipo == 'vila':
                for q in range(9): a, b = r.uniform(-1, 1)*m, r.uniform(-.8, .8)*m; s_ = 11; Q([(X+a-s_, Y+b), (X+a, Y+b-s_*.8), (X+a+s_, Y+b), (X+a+s_, Y+b+s_*.8), (X+a-s_, Y+b+s_*.8)], tin); Q([(X+a-s_*.8, Y+b), (X+a, Y+b-s_*.6), (X+a+s_*.8, Y+b), (X+a+s_*.8, Y+b+s_*.6), (X+a-s_*.8, Y+b+s_*.6)], (128, 88, 62))
            elif tipo == 'arvore':
                rn = np.random.default_rng(int(X)); seg = []
                def galho(ax, ay, an, co, es, n): bx, by = ax+np.cos(an)*co, ay+np.sin(an)*co; seg.append(((ax, ay), (bx, by), es)); [galho(bx, by, an+v+rn.normal(0, .12), co*.76, es*.64, n-1) for v in (-.62, -.05, .55)] if n else None
                galho(X, Y+m*.75, -np.pi/2, m*.62, m*.17, 5); [L([a, b], es+9, (172, 160, 128)) for a, b, es in seg]; [L([a, b], max(es, 2.6), (42, 37, 27)) for a, b, es in seg]
        elif tipo == 'copa':
            nv = N[min(h-1, int(Y/u)), min(w-1, int(X/u))]; v = np.array([98, 108, 106] if nv else [62, 72, 48])*r.uniform(.80, 1.16); c = lambda f: tuple(int(k*f) for k in v)
            bola(X+m*.12, Y+m*.16, m*.50, 1.15, c(.58)); bola(X, Y, m*.42, 1.25, c(.95)); bola(X-m*.10, Y-m*.20, m*.20, 1.1, c(1.22))
        elif tipo == 'moita': bola(X+m*.10, Y+m*.12, m*.42, 1.2, tom(Y, X, .55)); bola(X, Y, m*.36, 1.25, tuple(int(a*.45+b*.55) for a, b in zip((62, 66, 42), tom(Y, X, .62))))
        elif tipo == 'casa': a = r.uniform(-.5, .5); c = [(X+(x*np.cos(a)-y*np.sin(a))*m*.5, Y+(x*np.sin(a)+y*np.cos(a))*m*.5) for x, y in ((-1, -.7), (1, -.7), (1, .7), (-1, .7), (-1, -.7))]; Q(c, tom(Y, X, .88)); L(c, 1.7, tom(Y, X, .42))
        elif tipo == 'seca':
            for p_ in ([(0, 0), (.03, -.5), (-.04, -1)], [(.02, -.45), (.34, -.85)], [(.02, -.6), (-.32, -.92)], [(.2, -.67), (.22, -.98)]): L([(X+m*x, Y+m*y) for x, y in p_], 1.8, tom(Y, X, .42))
    im = np.asarray(g.resize((w, h), Image.LANCZOS)).astype(float)*(1+.03*np.random.default_rng(sem+91).standard_normal((h, w)))[..., None] # grão de papel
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
FUNDO, TINTA_, CLARO = '#3f433f', '#d9bd6a', '#6b5420'
TAREFAS = [('superficie', F.SUP, F.SUP_AGUA, F.SUP_ILHAS, F.SUP_CANAL, 3, 11, [(4500, 3560, 330), (5670, 1010, 150)]),
           ('subterraneo', F.UND, F.UND_AGUA, [], [], 4, 41, []), ('dlc', F.DLC, F.DLC_AGUA, [], [], 2.8, 71, [(2690, 2230, 190)])]
def fazer(a):
    c = camada(*a[:6], FUNDO, a[6])
    for x, y, R in a[7]: arvore(c, x, y, R, TINTA_, CLARO)
    return c
from multiprocessing import Pool
if os.environ.get('SO'): # prova rápida: só algumas regiões, ex. SO='Limgrave,Weeping Peninsula'
    q = os.environ['SO'].split(','); a = TAREFAS[0]; c = camada(a[0], [z for z in a[1] if z[0] in q], *a[2:6], FUNDO, a[6]); Image.fromarray(np.clip(c['im'], 0, 255).astype('uint8')).save(f'{saida}/prova.png'); print(c['x0'], c['y0'], c['u']); sys.exit()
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
