const tela = $('mapa'), ctx = tela.getContext('2d');
let L = 0, A = 0, DPR = 1;          // tamanho da tela em px CSS
let vista = null;                   // { x, y, s }: centro no mundo e px por unidade
let destaque = null;                // chave do ponto aberto
let inicioPulso = 0, pedido = 0, animacao = null;
let grupos = [], cacheGrupos = '', versaoPinos = 0;
let escolhendo = null;              // modo "escolher ponto no mapa"
const ESCALA_MAX = 3, TINTA = '#2a1a0f', OURO = '#ffd426';

const redesenhar = () => { if (!pedido) pedido = requestAnimationFrame(quadro); };
const pinosMudaram = () => { versaoPinos++; redesenhar(); };
const paraTela = (x, y) => [(x - vista.x) * vista.s + L / 2, (y - vista.y) * vista.s + A / 2];
const paraMundo = (px, py) => [(px - L / 2) / vista.s + vista.x, (py - A / 2) / vista.s + vista.y];

const regiaoAberta = () => camadas[prefs.camada].regioes.find(r => r.nome === prefs.filtros.regiao);
// enquadra o mapa escolhido: a região, com todos os pontos dela, ou a camada inteira
function vistaMapa() {
  const r = regiaoAberta(); if (!r) return vistaTotal();
  const l = { ...r.limites };
  for (const i of itens) if (i.temPino && i.camada === prefs.camada && i.regiaoNome === r.nome) { l.x0 = Math.min(l.x0, i.x - 40); l.x1 = Math.max(l.x1, i.x + 40); l.y0 = Math.min(l.y0, i.y - 40); l.y1 = Math.max(l.y1, i.y + 40); }
  return vistaTotal(l);
}
function vistaTotal(l = camadas[prefs.camada].limites) {
  const topo = 60, base = 12, dir = 60, util = Math.max(60, A - topo - base);
  const s = Math.min((L - dir - 12) / (l.x1 - l.x0), util / (l.y1 - l.y0));
  return { x: (l.x0 + l.x1) / 2 + (dir - 12) / 2 / s, y: (l.y0 + l.y1) / 2 - (topo + util / 2 - A / 2) / s, s };
}
function limitar(v) {
  const l = camadas[prefs.camada].limites, min = vistaTotal();
  v.s = Math.min(ESCALA_MAX, Math.max(min.s * .85, v.s));
  v.x = Math.min(Math.max(l.x1, min.x), Math.max(l.x0, v.x));
  v.y = Math.min(Math.max(l.y1, min.y), Math.max(Math.min(l.y0, min.y), v.y));
  return v;
}
function definirVista(v, salvar = true) {
  vista = limitar(v);
  prefs.vistas[prefs.camada] = { x: Math.round(vista.x * 10) / 10, y: Math.round(vista.y * 10) / 10, s: +vista.s.toPrecision(6) };
  if (salvar) salvarPrefs();
  if (escolhendo) atualizarEscolha();
  redesenhar();
}
function irPara(alvo) {
  const de = { ...vista }, ate = limitar({ ...alvo });
  if (poucoMovimento.matches || !A) { animacao = null; definirVista(ate); return; }
  animacao = { de, ate, t0: performance.now(), dur: 260 };
  redesenhar();
}
function zoomEm(px, py, fator, animado) {
  if (!vista || !A) return;
  const base = animado && animacao ? animacao.ate : vista;
  const s = Math.min(ESCALA_MAX, Math.max(vistaTotal().s * .85, base.s * fator));
  const wx = (px - L / 2) / base.s + base.x, wy = (py - A / 2) / base.s + base.y;
  const v = { x: wx - (px - L / 2) / s, y: wy - (py - A / 2) / s, s };
  if (animado) irPara(v); else { animacao = null; definirVista(v); }
}

// --- estado e agrupamento dos pinos ---
function contarPontos(ps) {
  let pend = 0, total = 0;
  for (const p of ps) for (const i of p.itens) if (passaFiltros(i, true) || (p.chave === destaque && !p.visivel)) { total++; if (!marcas.has(i.id)) pend++; }
  return { pend, total, estado: pend === 0 ? 'concluido' : pend === total ? 'pendente' : 'parcial' };
}
function calcularGrupos() {
  const passo = Math.pow(2, Math.round(Math.log2(vista.s) * 3) / 3); // escala em degraus: os grupos não tremem na pinça
  const chave = [prefs.camada, passo, versaoPinos, destaque].join('|');
  if (chave === cacheGrupos) return;
  cacheGrupos = chave;
  const vivos = [];
  for (const p of pontos.values()) {
    if (p.camada !== prefs.camada) continue;
    p.visivel = p.itens.some(i => passaFiltros(i, true));
    const some = !p.visivel || (prefs.filtros.faltando && !p.itens.some(i => passaFiltros(i)));
    if (some && p.chave !== destaque) continue;
    vivos.push(p);
  }
  const R = 30 / passo, celulas = new Map();
  grupos = [];
  const novo = p => {
    const g = { x: p.x, y: p.y, pontos: [p] };
    grupos.push(g);
    return g;
  };
  for (const p of vivos) {
    if (p.chave === destaque) { novo(p).solo = true; continue; } // o ponto aberto nunca some num grupo
    const cx = Math.floor(p.x / R), cy = Math.floor(p.y / R);
    let melhor = null, d = R;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const g of celulas.get((cx + a) + ',' + (cy + b)) || []) {
      const q = Math.hypot(g.pontos[0].x - p.x, g.pontos[0].y - p.y);
      if (q < d) { d = q; melhor = g; }
    }
    if (melhor) melhor.pontos.push(p);
    else { const g = novo(p), k = cx + ',' + cy; if (!celulas.has(k)) celulas.set(k, []); celulas.get(k).push(g); }
  }
  // junta os grupos que ainda ficariam um em cima do outro
  const centro = g => { g.x = g.pontos.reduce((s, p) => s + p.x, 0) / g.pontos.length; g.y = g.pontos.reduce((s, p) => s + p.y, 0) / g.pontos.length; };
  grupos.forEach(centro);
  for (let mexeu = true; mexeu;) {
    mexeu = false;
    for (let a = 0; a < grupos.length; a++) for (let b = a + 1; b < grupos.length; b++) {
      const A1 = grupos[a], B1 = grupos[b];
      if (A1.solo || B1.solo) continue;
      const min = A1.pontos.length > 1 || B1.pontos.length > 1 ? 34 : 26;
      if (Math.hypot(A1.x - B1.x, A1.y - B1.y) * passo < min) { A1.pontos.push(...B1.pontos); centro(A1); grupos.splice(b--, 1); mexeu = true; }
    }
  }
  for (const g of grupos) {
    Object.assign(g, contarPontos(g.pontos));
    g.varios = g.pontos.length > 1;
    g.forma = g.varios ? 'grupo' : precisaoDoPonto(g.pontos[0]);
    if (!g.varios) { // um lugar só: o ícone diz o que há nele
      const p = g.pontos[0], cats = [...new Set(p.itens.filter(i => !marcas.has(i.id) && (passaFiltros(i, true) || !p.visivel)).map(i => i.categoria))], gr = new Set(cats.map(c => grupoDe[c]));
      g.icone = cats.length === 1 ? cats[0] : gr.size === 1 ? ICONE_GRUPO[[...gr][0]] : 'misto';
    }
    const dig = String(g.pend).length;
    g.r = g.estado === 'concluido' ? 10 : g.varios ? 9 + dig * 2 : 12;
  }
  const peso = { concluido: 0, parcial: 1, pendente: 2 };
  grupos.sort((a, b) => (a.solo ? 1 : 0) - (b.solo ? 1 : 0) || peso[a.estado] - peso[b.estado] || a.r - b.r);
  const nada = !vivos.length;
  if (nada) {
    const fora = {};
    for (const p of pontos.values()) if (p.camada !== prefs.camada && p.itens.some(i => passaFiltros(i))) fora[p.camada] = 1;
    const l = Object.keys(fora).map(c => CAMADAS[c]);
    $('mapa-vazio').textContent = 'Nenhum pino nesta camada com estes filtros.' + (l.length ? ` Há em ${l.join(' e ')}.` : '');
  }
  $('mapa-vazio').hidden = !nada || !!escolhendo;
}

// --- desenho ---
// Todo pino é um medalhão redondo. A borda diz a precisão: mira = ponto exato; lisa = perto daqui; tracejada = aproximado.
// A graça exata não torna exata a arma que está "perto" dela: a mira só vale se servir a tudo o que o pino mostra.
function precisaoDoPonto(p) {
  let l = p.itens.filter(i => passaFiltros(i, true)); if (!l.length) l = p.itens;
  const falta = l.filter(i => !marcas.has(i.id)); if (falta.length) l = falta;
  return l.every(i => i.precisao === 'exato' || i.precisao === 'meu') ? 'exato' : l.every(i => i.precisao === 'aproximado') ? 'aproximado' : 'perto';
}
const forma = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); };
function selinho(c, x, y, texto) {
  c.font = '700 11px Roboto, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = Math.max(15, c.measureText(texto).width + 8); c.beginPath(); c.roundRect(x - w / 2, y - 7.5, w, 15, 7.5);
  c.fillStyle = TINTA; c.fill(); c.strokeStyle = OURO; c.lineWidth = 1.2; c.stroke(); c.fillStyle = OURO; c.fillText(texto, x, y + .5);
}
// Marcador de "já peguei": alfinete verde com visto, a ponta no lugar.
const VERDE = '#2c6e3f';
function marcador(c, x, y, r) {
  const cy = y - r * 1.75, a = .62;
  c.lineJoin = 'round'; c.beginPath(); c.arc(x, cy, r, Math.PI / 2 + a, Math.PI / 2 - a); c.lineTo(x, y); c.closePath();
  c.strokeStyle = TINTA; c.lineWidth = 5.5; c.stroke(); c.strokeStyle = '#fff7dc'; c.lineWidth = 2.6; c.stroke(); c.fillStyle = VERDE; c.fill();
  c.beginPath(); c.moveTo(x - r * .45, cy + r * .02); c.lineTo(x - r * .1, cy + r * .38); c.lineTo(x + r * .5, cy - r * .36); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = r * .26; c.stroke(); c.lineCap = 'butt';
}
let queda = null; // { chave, t0 }: o marcador que acabou de ser posto cai no lugar
function cravar(item) {
  if (!item || !item.temPino || !vista) return;
  queda = { chave: item.chavePonto, t0: performance.now() };
  if (abaAtual === 'lista' && !pontoAberto && A > 40) { // marcou pela lista com o mapa à vista: leva o mapa até lá
    if (prefs.camada !== item.camada) trocarCamada(item.camada);
    destaque = item.chavePonto;
    const [x, y] = paraTela(item.x, item.y);
    if (vista.s < .3 || x < 40 || y < 100 || x > L - 80 || y > A - 40) irPara({ x: item.x, y: item.y, s: Math.max(vista.s, .4) });
  }
  redesenhar();
}
function desenharPino(c, x, y, g) {
  c.lineJoin = 'round';
  const tracejado = g.forma === 'aproximado' ? [4, 3] : [];
  if (g.estado === 'concluido') { marcador(c, x, y, 10); if (g.total > 1) selinho(c, x + 11, y - 27, String(g.total)); return; }
  if (g.varios) { forma(c, x, y, g.r + 3); c.fillStyle = TINTA; c.fill(); c.strokeStyle = OURO; c.lineWidth = 1.5; c.stroke(); }
  if (g.estado === 'parcial') { // anel em volta: a parte verde é o que já foi pego
    const r = g.r + (g.varios ? 6 : 4.5), feito = (g.total - g.pend) / g.total;
    forma(c, x, y, r); c.strokeStyle = TINTA; c.lineWidth = 6; c.stroke();
    c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(.08, feito)); c.strokeStyle = '#7fd894'; c.lineWidth = 3; c.stroke();
  }
  if (g.forma === 'exato') {
    const a = g.r + (g.estado === 'parcial' ? 6 : 0), b = a + 5; c.beginPath();
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + i * a, y + j * a); c.lineTo(x + i * b, y + j * b); }
    c.lineCap = 'round'; c.strokeStyle = TINTA; c.lineWidth = 4.2; c.stroke(); c.strokeStyle = OURO; c.lineWidth = 1.6; c.stroke(); c.lineCap = 'butt';
  }
  forma(c, x, y, g.r); c.fillStyle = OURO; c.fill();
  c.strokeStyle = TINTA; c.lineWidth = 2.2; c.setLineDash(tracejado); c.stroke(); c.setLineDash([]);
  c.fillStyle = TINTA;
  if (g.varios) { c.font = '700 12.5px Roboto, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(g.pend, x, y + .5); return; }
  iconeNoMapa(c, g.icone, x, y, 16);
  if (g.estado === 'parcial') marcador(c, x - g.r * .95, y - g.r * .35, 6);
  if (g.pend > 1) selinho(c, x + g.r * .85, y - g.r * .85, String(g.pend));
}
function textoComHalo(t, x, y) {
  const cor = '#fbf0d0';
  ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(24,20,14,.9)'; ctx.lineWidth = 4; ctx.strokeText(t, x, y);
  ctx.fillStyle = cor; ctx.fillText(t, x, y);
}
// nome comprido vira duas linhas quando o mapa está pequeno
function quebrar(nome) {
  const m = nome.length / 2, cortes = [...nome.matchAll(/ /g)].map(x => x.index).sort((a, b) => Math.abs(a - m) - Math.abs(b - m));
  return nome.length < 12 || !cortes.length ? [nome] : [nome.slice(0, cortes[0]), nome.slice(cortes[0] + 1)];
}
const cruza = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// O terreno é pintado num bitmap maior que a tela e reaproveitado enquanto o dedo se move.
const terreno = { c: document.createElement('canvas'), v: null, chave: '', folga: 0, relogio: 0, nitido: false };
function pintarTerreno() {
  const cam = camadas[prefs.camada], { s } = vista, g = terreno.c.getContext('2d', { alpha: false });
  const F = terreno.folga = Math.round(Math.min(L, A) * .25), W = L + 2 * F, H = A + 2 * F;
  if (terreno.c.width !== Math.round(W * DPR) || terreno.c.height !== Math.round(H * DPR)) { terreno.c.width = Math.round(W * DPR); terreno.c.height = Math.round(H * DPR); }
  terreno.v = { ...vista }; terreno.nitido = true;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = '#3f433f'; g.fillRect(0, 0, W, H);
  g.setTransform(DPR * s, 0, 0, DPR * s, DPR * (W / 2 - vista.x * s), DPR * (H / 2 - vista.y * s));
  g.lineJoin = 'round'; g.imageSmoothingQuality = 'high';
  const t = cam.terreno;
  if (t && t.pronto) g.drawImage(t.img, t.x, t.y, t.largura, t.altura);
  else { g.fillStyle = '#83855f'; g.fill(cam.contorno); }
  texturizar(g, cam, s, W, H);
  g.strokeStyle = 'rgba(22,18,12,.8)'; g.lineWidth = 1.3 / s; g.stroke(cam.contorno);
  // divisa entre regiões: tracejado de carta antiga
  g.setLineDash([7 / s, 5 / s]); g.strokeStyle = 'rgba(24,20,14,.55)'; g.lineWidth = 3.4 / s; g.stroke(cam.divisas);
  g.strokeStyle = 'rgba(240,226,184,.8)'; g.lineWidth = 1.3 / s; g.stroke(cam.divisas); g.setLineDash([]);
  if (temaEscuro()) { // o mar escurece bem mais que a terra, senão os dois se confundem
    g.globalCompositeOperation = 'multiply';
    const mar = new Path2D(); mar.rect(vista.x - W / s, vista.y - H / s, 2 * W / s, 2 * H / s); mar.addPath(cam.contorno);
    g.fillStyle = '#b4b0a8'; g.fill(mar, 'evenodd'); g.fillStyle = '#d0cabd'; g.fill(cam.contorno, 'evenodd');
    g.globalCompositeOperation = 'source-over';
  }
  const r = regiaoAberta();
  if (r) { // só o mapa escolhido fica aceso, com a beira da água; o resto escurece
    const v = pintarTerreno.veu || (pintarTerreno.veu = document.createElement('canvas')), k = v.getContext('2d');
    v.width = Math.ceil(W); v.height = Math.ceil(H);
    k.fillStyle = 'rgba(13,13,11,.68)'; k.fillRect(0, 0, W, H);
    k.setTransform(s, 0, 0, s, W / 2 - vista.x * s, H / 2 - vista.y * s);
    k.globalCompositeOperation = 'destination-out'; k.lineJoin = 'round'; k.fill(r.path, 'evenodd');
    for (const q of [130, 105, 80, 58, 38, 20]) { k.lineWidth = q; k.strokeStyle = 'rgba(0,0,0,.34)'; k.stroke(r.path); }
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.drawImage(v, 0, 0, W, H);
  }
}
function colarTerreno() {
  const chave = [prefs.camada, L, A, DPR, temaEscuro(), prefs.filtros.regiao].join('|'), v = terreno.v, F = terreno.folga;
  let k = v ? vista.s / v.s : 0;
  // canto do bitmap na tela atual; se faltar mapa em alguma borda ou a escala mudar muito, pinta de novo
  const canto = () => [L / 2 + (terreno.v.x - vista.x) * vista.s - (L / 2 + terreno.folga) * k, A / 2 + (terreno.v.y - vista.y) * vista.s - (A / 2 + terreno.folga) * k];
  let p = v && canto();
  const cobre = p && p[0] <= 0 && p[1] <= 0 && p[0] + (L + 2 * F) * k >= L && p[1] + (A + 2 * F) * k >= A;
  if (chave !== terreno.chave || !cobre || k > 1.6 || k < .6 || (k !== 1 && !terreno.nitido)) {
    terreno.chave = chave; pintarTerreno(); k = 1; p = canto();
  } else if (k !== 1) { // escala diferente: serve durante o gesto e fica nítido logo depois
    clearTimeout(terreno.relogio);
    terreno.relogio = setTimeout(() => { terreno.nitido = false; redesenhar(); }, 130);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(terreno.c, Math.round(p[0] * DPR), Math.round(p[1] * DPR), terreno.c.width * k, terreno.c.height * k);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

let desvios = new Map(), chaveDesvios = ''; // onde cada rótulo de região ficou, em relação ao ponto dele
function quadro(agora) {
  pedido = 0;
  if (!vista || L < 2 || A < 2) return;
  if (animacao) {
    const a = animacao, k = Math.min(1, Math.max(0, (agora - a.t0) / a.dur)), e = 1 - Math.pow(1 - k, 3);
    const s = a.de.s * Math.pow(a.ate.s / a.de.s, e);
    // com zoom, o centro acompanha a escala para o alvo não fugir da tela
    const m = Math.abs(a.ate.s / a.de.s - 1) < .001 ? e : (1 / a.de.s - 1 / s) / (1 / a.de.s - 1 / a.ate.s);
    if (k === 1) animacao = null;
    definirVista(k === 1 ? a.ate : { x: a.de.x + (a.ate.x - a.de.x) * m, y: a.de.y + (a.ate.y - a.de.y) * m, s }, k === 1);
  }
  const cam = camadas[prefs.camada], { s } = vista;
  calcularGrupos();
  colarTerreno();
  const caixasPinos = [];
  for (const g of grupos) {
    const [x, y] = paraTela(g.x, g.y);
    if (x < -30 || y < -30 || x > L + 30 || y > A + 30) continue;
    if (g.solo) {
      const t = (agora - inicioPulso) / 1300, r = g.r + 11;
      if (t < 1 && !poucoMovimento.matches) {
        const k = (t * 2) % 1;
        ctx.beginPath(); ctx.arc(x, y, r + k * 26, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 3; ctx.stroke();
        redesenhar();
      }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.strokeStyle = TINTA; ctx.lineWidth = 7; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.5; ctx.stroke();
    }
    desenharPino(ctx, x, y, g);
    if (queda && g.pontos.some(p => p.chave === queda.chave)) {
      const t = (agora - queda.t0) / 520;
      if (t >= 1 || poucoMovimento.matches) queda = null;
      else { const k = 1 - Math.max(0, t), alto = Math.abs(Math.cos((1 - k) * Math.PI * 1.5)) * k * 70; marcador(ctx, x, y - alto, 13); redesenhar(); }
    }
    const m = g.r + (g.solo ? 16 : 3), alto = g.estado === 'concluido' ? 20 : 0; caixasPinos.push([x - m, y - m - alto, x + m, y + m]);
  }

  // rótulos de região: sempre por cima, desviando uns dos outros e, se der, dos pinos
  const ct = $('controles-mapa'), ocupado = [[0, 0, L, 56], [ct.offsetLeft - 4, ct.offsetTop - 4, L, A]];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tam = Math.min(20, 13.5 + Math.max(0, Math.log2(s / .05)) * 1.9);
  ctx.font = `700 ${tam}px "Alegreya", Georgia, serif`;
  const rotulos = [], movendo = dedos.size > 0 || !!animacao, chaveR = cacheGrupos.split('|', 2).join('|');
  if (!movendo || chaveR.split('|')[0] !== chaveDesvios.split('|')[0]) desvios = new Map();
  chaveDesvios = chaveR;
  const aberta = regiaoAberta();
  for (const r of aberta ? [] : cam.regioes) {
    const partes = s < .14 ? quebrar(nomeRegiao(r.nome)) : [nomeRegiao(r.nome)], [x0, y0] = paraTela(r.x, r.y);
    const w = Math.max(...partes.map(t => ctx.measureText(t).width)) / 2 + 3, h = tam * partes.length / 2 + 2;
    if (x0 > -w && x0 < L + w && y0 > -h && y0 < A + h) rotulos.push({ r, partes, x0, y0, w, h, caixa: null, alheia: new Map() });
  }
  const candidato = (o, dx, dy) => { const x = Math.min(Math.max(o.x0 + dx, o.w + 4), L - o.w - 4), y = Math.min(Math.max(o.y0 + dy, 58 + o.h), A - o.h - 3); return { x, y, dx, dy, caixa: [x - o.w, y - o.h, x + o.w, y + o.h] }; };
  // em terra de outra região o rótulo engana; conta quantas partes dele caem lá
  const invasao = (o, c) => { const k = c.dx + ',' + c.dy; if (!o.alheia.has(k)) o.alheia.set(k, [-.7, 0, .7].filter(m => { const n = regiaoEm(prefs.camada, ...paraMundo(c.x + m * o.w, c.y)); return n && n !== o.r.nome; }).length); return o.alheia.get(k); };
  for (let volta = 0; volta < 3; volta++) for (const o of rotulos) {
    const salvo = desvios.get(o.r.nome);
    if (salvo) { o.caixa = candidato(o, ...salvo); continue; }
    let melhor = null, custo = Infinity;
    for (const dy of [0, 14, -14, 28, -28, 42, -42, 56, -56, 72, -72]) for (const dx of [0, 20, -20, 40, -40, 60, -60, 80, -80]) {
      const c = candidato(o, dx, dy);
      if (ocupado.some(q => cruza(q, c.caixa)) || Math.hypot(c.x - o.x0, c.y - o.y0) > 66) continue; // longe demais engana
      let q = Math.hypot(c.x - o.x0, c.y - o.y0) * 1.2 + caixasPinos.filter(q => cruza(q, c.caixa)).length * 120;
      for (const z of rotulos) if (z !== o && z.caixa && cruza(z.caixa.caixa, c.caixa)) q += volta ? 1000 : 150;
      if (q < custo) q += invasao(o, c) * 45;
      if (q < custo) { custo = q; melhor = c; }
    }
    o.caixa = melhor;
  }
  for (const o of rotulos) {
    if (!o.caixa || ocupado.some(q => cruza(q, o.caixa.caixa))) continue;
    if (s < .14 && caixasPinos.some(q => cruza([q[0] + 5, q[1] + 5, q[2] - 5, q[3] - 5], o.caixa.caixa))) continue; // de longe, o número do pino vale mais que o nome
    desvios.set(o.r.nome, [o.caixa.dx, o.caixa.dy]);
    ocupado.push(o.caixa.caixa);
    o.partes.forEach((t, i) => textoComHalo(t, o.caixa.x, o.caixa.y + (i - (o.partes.length - 1) / 2) * tam));
  }

  // nomes dos locais: só de perto e sem sobrepor nada
  if (s > .42) {
    ctx.font = '400 15px "Alegreya Sans", sans-serif';
    const caixas = ocupado.concat(caixasPinos);
    for (const g of [...grupos].reverse()) {
      if (g.varios) continue;
      const [x, y] = paraTela(g.x, g.y);
      if (x < 0 || y < 0 || x > L || y > A) continue;
      const nome = g.pontos[0].nome, w = ctx.measureText(nome).width / 2 + 2, y1 = y + g.r + (g.solo ? 26 : 15), b = [x - w, y1 - 9, x + w, y1 + 9];
      if (caixas.some(o => cruza(o, b))) continue;
      caixas.push(b); textoComHalo(nome, x, y1);
    }
  }
}
const escuroSistema = matchMedia('(prefers-color-scheme: dark)');
// no automático, a página do Claude pode impor claro ou escuro por data-theme
const temaPedido = () => prefs.tema !== 'auto' ? prefs.tema : ({ dark: 'escuro', light: 'claro' })[document.documentElement.dataset.theme] || 'auto';
const temaEscuro = () => temaPedido() === 'escuro' || (temaPedido() === 'auto' && escuroSistema.matches);

// --- camada, destaque ---
function trocarCamada(c) {
  animacao = null;
  prefs.camada = c;
  nomearMapa();
  vista = null;
  if (A > 1) definirVista(prefs.vistas[c] ? { ...prefs.vistas[c] } : vistaTotal());
  else salvarPrefs();
}
function destacar(chave) { destaque = chave; inicioPulso = performance.now(); redesenhar(); }

function verNoMapa(item) {
  if (!item.temPino) return;
  if (!telaLarga.matches && prefs.painel === 'lista') definirPainel('meio', true);
  medir();
  if (prefs.camada !== item.camada) trocarCamada(item.camada);
  destacar(item.chavePonto);
  const v = { x: item.x, y: item.y, s: Math.max(vista ? vista.s : 0, .55) };
  irPara(v);
}
function abrirGrupo(g) {
  if (g.varios) {
    const xs = g.pontos.map(p => p.x), ys = g.pontos.map(p => p.y);
    const lx = Math.max(...xs) - Math.min(...xs), ly = Math.max(...ys) - Math.min(...ys);
    const s = Math.min((L - 110) / Math.max(lx, 1), (A - 130) / Math.max(ly, 1), ESCALA_MAX);
    if (vista.s < ESCALA_MAX * .95) { irPara({ x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2, s: Math.max(s, vista.s * 1.7) }); return; }
  }
  // um só item no que está à vista: o toque já crava o marcador; tirar continua pedindo um toque na lista
  const l = g.pontos.flatMap(p => p.itens), vis = l.filter(i => passaFiltros(i, true)), alvo = vis.length ? vis : l;
  abrirPontos(g.pontos);
  if (alvo.length === 1 && !marcas.has(alvo[0].id)) marcar(alvo[0].id, true);
}

// --- toque, mouse e teclado ---
const dedos = new Map();
let gesto = null, ultimoToqueVazio = 0;
const local = e => { const r = tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function iniciarGesto() {
  const d = [...dedos.values()];
  gesto.x = d.reduce((s, p) => s + p[0], 0) / d.length; gesto.y = d.reduce((s, p) => s + p[1], 0) / d.length;
  gesto.dist = d.length > 1 ? Math.hypot(d[0][0] - d[1][0], d[0][1] - d[1][1]) : 0;
}
tela.addEventListener('pointerdown', e => {
  if (e.button > 0 || !vista) return;
  tela.setPointerCapture(e.pointerId);
  if (!dedos.size) gesto = { moveu: false, ini: local(e) };
  dedos.set(e.pointerId, local(e));
  if (dedos.size > 1) gesto.moveu = true;
  if (animacao) { animacao = null; definirVista(vista); }
  iniciarGesto();
});
tela.addEventListener('pointermove', e => {
  if (!dedos.has(e.pointerId) || !vista) return;
  dedos.set(e.pointerId, local(e));
  if (!gesto.moveu) {
    const [x, y] = local(e);
    if (Math.hypot(x - gesto.ini[0], y - gesto.ini[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
    gesto.moveu = true;
  }
  const antes = { x: gesto.x, y: gesto.y, d: gesto.dist };
  iniciarGesto();
  const [wx, wy] = paraMundo(antes.x, antes.y);
  const f = antes.d && gesto.dist ? gesto.dist / antes.d : 1;
  const s = Math.min(ESCALA_MAX, Math.max(vistaTotal().s * .85, vista.s * f));
  definirVista({ x: wx - (gesto.x - L / 2) / s, y: wy - (gesto.y - A / 2) / s, s });
});
function soltar(e) {
  if (!dedos.delete(e.pointerId)) return;
  if (dedos.size) { iniciarGesto(); return; }
  if (e.type === 'pointerup' && !gesto.moveu) tocar(...local(e));
}
tela.addEventListener('pointerup', soltar);
tela.addEventListener('pointercancel', soltar);
tela.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = local(e); zoomEm(x, y, Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016))); }, { passive: false });

function pinoEm(px, py) {
  let melhor = null, d = Infinity;
  for (const g of grupos) {
    const [x, y] = paraTela(g.x, g.y), q = Math.min(Math.hypot(x - px, y - py), g.estado === 'concluido' ? Math.hypot(x - px, y - 17 - py) : Infinity);
    if (q <= Math.max(22, g.r + 6) && q < d) { d = q; melhor = g; } // alvo de 44 px ou mais
  }
  return melhor;
}
function tocar(px, py) {
  const g = pinoEm(px, py);
  if (escolhendo) {
    const [x, y] = g && !g.varios ? [g.x, g.y] : paraMundo(px, py);
    irPara({ x, y, s: vista.s });
    return;
  }
  if (g) { abrirGrupo(g); return; }
  if (performance.now() - ultimoToqueVazio < 320) { ultimoToqueVazio = 0; zoomEm(px, py, 2, true); return; }
  ultimoToqueVazio = performance.now();
}
tela.addEventListener('keydown', e => {
  const p = 70;
  const f = { ArrowLeft: [-p, 0], ArrowRight: [p, 0], ArrowUp: [0, -p], ArrowDown: [0, p] }[e.key];
  if (f) irPara({ x: vista.x + f[0] / vista.s, y: vista.y + f[1] / vista.s, s: vista.s });
  else if (e.key === '+' || e.key === '=') zoomEm(L / 2, A / 2, 1.6, true);
  else if (e.key === '-') zoomEm(L / 2, A / 2, 1 / 1.6, true);
  else if (e.key === '0') irPara(vistaMapa());
  else return;
  e.preventDefault();
});
$('b-mais').onclick = () => zoomEm(L / 2, A / 2, 1.7, true);
$('b-menos').onclick = () => zoomEm(L / 2, A / 2, 1 / 1.7, true);
$('b-tudo').onclick = () => { if (vista) irPara(vistaMapa()); };

// --- escolher o mapa: uma camada inteira ou uma região, que também filtra a lista ---
const NOME_INTEIRO = { superficie: 'Superfície inteira', subterraneo: 'Subterrâneo inteiro', dlc: 'DLC inteira' };
function contasPorMapa() {
  const f = prefs.filtros, r = f.regiao, n = {}, soma = (k, i) => { const c = n[k] || (n[k] = [0, 0]); c[1]++; if (marcas.has(i.id)) c[0]++; };
  f.regiao = '';
  for (const i of itens) if (passaFiltros(i, true)) { soma(i.regiaoNome, i); if (i.camada) soma('*' + i.camada, i); }
  f.regiao = r; return n;
}
const contaTexto = c => `${num((c || [0, 0])[0])}/${num((c || [0, 0])[1])}`;
function nomearMapa() {
  const r = regiaoAberta(), n = contasPorMapa(), nome = r ? nomeRegiao(r.nome) : NOME_INTEIRO[prefs.camada], c = contaTexto(n[r ? r.nome : '*' + prefs.camada]);
  $('nome-mapa').textContent = nome; $('conta-mapa').textContent = c;
  $('b-mapa').setAttribute('aria-label', `${nome} ${c}. Escolher mapa`);
}
let regiaoVista = prefs.filtros.regiao;
function seguirRegiao() { // chamado a cada mudança de filtro, venha de onde vier
  const nova = prefs.filtros.regiao;
  if (nova !== regiaoVista) {
    regiaoVista = nova;
    const c = Object.keys(camadas).find(c => camadas[c].regioes.some(r => r.nome === nova));
    if (c) { if (c !== prefs.camada) trocarCamada(c); if (vista && A > 1) irPara(vistaMapa()); }
  }
  nomearMapa();
}
function escolherMapa(camada, regiao) {
  const mudou = camada !== prefs.camada || regiao !== prefs.filtros.regiao;
  if (camada !== prefs.camada) trocarCamada(camada);
  prefs.filtros.regiao = regiao; filtrosMudaram();
  if (mudou && !regiao && vista && A > 1) irPara(vistaTotal());
  $('b-mapa').focus({ preventScroll: true });
}
$('b-mapa').onclick = () => {
  const n = contasPorMapa(), aberta = regiaoAberta();
  const botao = (nome, chave, ligado, acao, extra) => el('button', { type: 'button', 'aria-pressed': String(ligado), onclick: () => { $('dialogo').close(); acao(); }, ...extra }, el('span', {}, nome), el('span', { class: 'conta' }, contaTexto(n[chave])));
  dialogo('Escolher mapa', [el('p', {}, 'O mapa e a lista mostram só os objetivos do lugar escolhido.'),
    ...Object.keys(CAMADAS).flatMap(c => [el('h3', { 'aria-level': 3 }, CAMADAS[c]), el('div', { class: 'mapas' },
      botao(NOME_INTEIRO[c], '*' + c, !aberta && prefs.camada === c, () => escolherMapa(c, ''), { class: 'inteiro', 'data-camada': c }),
      camadas[c].regioes.map(r => botao(nomeRegiao(r.nome), r.nome, aberta === r, () => escolherMapa(c, r.nome), { 'data-regiao': r.nome })))])],
  [{ texto: 'Fechar' }]);
};

function medir() {
  const r = $('area-mapa').getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
  const l = Math.round(r.width), a = Math.round(r.height);
  if (l === L && a === A && d === DPR && vista) return;
  L = l; A = a; DPR = d;
  if (L < 2 || A < 2) return;
  tela.width = Math.round(L * DPR); tela.height = Math.round(A * DPR);
  if (!vista) definirVista(prefs.vistas[prefs.camada] ? { ...prefs.vistas[prefs.camada] } : vistaTotal(), false);
  const p = destaque && pontos.get(destaque);
  if (p && p.camada === prefs.camada && !animacao) { // o painel cresceu e cobriu o ponto aberto
    const [x, y] = paraTela(p.x, p.y);
    if (x < 30 || y < 70 || x > L - 60 || y > A - 30) definirVista({ x: p.x, y: p.y, s: vista.s });
  }
  // desenha já: trocar o tamanho do canvas apaga o conteúdo
  if (pedido) cancelAnimationFrame(pedido);
  quadro(performance.now());
}
new ResizeObserver(medir).observe($('area-mapa'));

$('b-legenda').onclick = () => {
  const amostra = g => { const c = el('canvas', { width: 156, height: 132, 'aria-hidden': 'true' }), x = c.getContext('2d'); x.scale(3, 3); desenharPino(x, 26, g.estado === 'concluido' ? 34 : 23, { varios: false, r: 12, icone: 'chefe', estado: 'pendente', pend: 1, total: 1, ...g }); return c; };
  const linha = (g, t) => el('li', {}, amostra(g), el('span', {}, t));
  dialogo('Legenda do mapa', [el('ul', { class: 'legenda' },
    linha({ forma: 'exato' }, 'Com mira: está exatamente neste ponto.'),
    linha({ forma: 'perto' }, 'Borda lisa: fica perto daqui. O pino marca a graça ou masmorra mais próxima.'),
    linha({ forma: 'aproximado' }, 'Borda tracejada: local aproximado, confira em “Como pegar”.'),
    linha({ forma: 'perto', icone: 'espada', pend: 3, total: 3 }, 'Número no canto: quantos faltam neste lugar.'),
    linha({ forma: 'perto', icone: 'espada', estado: 'parcial', pend: 2, total: 5 }, 'Anel verde: parte já foi pega.'),
    linha({ forma: 'exato', estado: 'concluido', pend: 0, r: 10 }, 'Marcador verde: já peguei. Aparece quando você toca no pino ou marca na lista.'),
    linha({ forma: 'grupo', varios: true, pend: 24, total: 24, r: 13 }, 'Só número: vários lugares juntos. Toque para aproximar.')),
    el('h3', { 'aria-level': 3 }, 'Ícones'),
    el('ul', { class: 'legenda-icones' }, [...ordemCategoria, 'misto'].map(c => el('li', {}, desenho(c), c === 'misto' ? 'Tipos diferentes juntos' : nomeCategoria(c))))],
  [{ texto: 'Fechar', classe: 'forte' }]);
};
