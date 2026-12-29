// Gera dados FALSOS para testar o app sem os arquivos reais de dados/.
// Uso: node testes/gerar-dados-teste.mjs <clone de CreateDDy/EldenRing_MapInteractive>
// Os Locais de Graça têm posição real. O resto são registros "de teste" presos a eles.
// Nunca use a saída como base do app: os id começam com "teste-".
import fs from 'node:fs';
import path from 'node:path';
const origem = process.argv[2];
const saida = path.join(import.meta.dirname, 'dados-teste');
const ler = f => JSON.parse(fs.readFileSync(path.join(origem, 'DATA', f), 'utf8'));

const REG = [
  [/^(Limgrave|Stormhill|Stormveil|Stranded)/, 'Limgrave'], [/^Weeping/, 'Weeping Peninsula'],
  [/^(Liurnia|Bellum|Ruin|Moonlight|Raya)/, 'Liurnia'], [/^(Mt|Volcano)/, 'Mt. Gelmir'],
  [/^Altus/, 'Altus Plateau'], [/^(Capital|Leyndell|Subterranean)/, 'Leyndell'], [/^(Caelid|Swamp|Greyoll)/, 'Caelid'],
  [/^(Forbidden|Mountaintops)/, 'Mountaintops of the Giants'], [/^Consecrated/, 'Consecrated Snowfield'],
  [/^(Miquella|Elphael)/, "Miquella's Haligtree"], [/^Crumbling/, 'Crumbling Farum Azula'],
  [/^(Ainsel|Lake)/, 'Ainsel River'], [/^(Siofra|Nokron)/, 'Siofra River'], [/^Mohgwyn/, 'Mohgwyn Palace'], [/^Deeproot/, 'Deeproot Depths'],
  [/^(Gravesite|Castle_E|Belurat)/, 'Gravesite Plain'], [/^(Cerulean|Stone)/, 'Cerulean Coast'], [/^Charo/, "Charo's Hidden Grave"], [/^Jagged/, 'Jagged Peak'],
  [/^(Scadu_|Shadow|Scaduview)/, 'Scadu Altus'], [/^(Abyssal|Midra)/, 'Abyssal Woods'], [/^(Rauh|Ancient)/, 'Rauh Base'], [/^Enir/, 'Enir-Ilim'],
];
const CAM = { Hub: 'superficie', surface: 'superficie', underground: 'subterraneo', dlc: 'dlc' };
const pontos = [];
for (const [c, regs] of Object.entries(ler('locations/graces.json')))
  for (const [r, l] of Object.entries(regs)) for (const g of l)
    pontos.push({ nome: g.name_en, x: g.x, y: g.y, camada: CAM[c], regiao: c === 'Hub' ? 'Roundtable Hold' : REG.find(([k]) => k.test(r))[1] });

const categorias = { graca: 'Locais de Graça', chefe: 'Chefes', tali: 'Talismãs', enc: 'Encantamentos', cinzag: 'Cinzas de guerra', cinzae: 'Cinzas espirituais', feit: 'Feitiços', scadu: 'Fragmentos de Scadutree', semente: 'Sementes douradas', cristal: 'Lágrimas de cristal', rever: 'Cinzas reverenciadas', lagrima: 'Lágrimas sagradas', pintura: 'Pinturas', mausoleu: 'Mausoléus e caixões', lendaria: 'Armas lendárias', memoria: 'Pedras da memória', final: 'Finais e marcos' };
const qtd = { graca: 350, chefe: 207, tali: 154, enc: 129, cinzag: 115, cinzae: 84, feit: 84, scadu: 50, semente: 45, cristal: 40, rever: 25, lagrima: 12, pintura: 10, mausoleu: 10, lendaria: 9, memoria: 8, final: 7 };
const itens = [];
const p1 = n => pontos.find(p => p.nome === n);
const add = (cat, nome, p, extra = {}) => itens.push({ id: `teste-${cat}-${String(itens.length).padStart(4, '0')}`, categoria: cat, nome, local: p.nome, x: p.x, y: p.y, camada: p.camada, regiao: p.regiao, precisao: 'ponto_mais_proximo', trofeu: ['tali', 'enc', 'cinzag', 'feit', 'cinzae', 'lendaria'].includes(cat) && itens.length % 3 === 0, perdivel: false, dlc: p.camada === 'dlc', ...extra });
for (const p of pontos) add('graca', p.nome, p, { precisao: 'exato' });
const mohg = pontos.find(p => /Dynasty Mausoleum Midpoint/.test(p.nome)) || pontos.find(p => p.regiao === 'Mohgwyn Palace');
const ley = pontos.filter(p => p.regiao === 'Leyndell');
add('chefe', 'Mohg, Lord of Blood', mohg, { precisao: 'exato', trofeu: true });
add('chefe', 'Lichdragon Fortissax', pontos.find(p => p.regiao === 'Deeproot Depths'), { precisao: 'exato', trofeu: true, perdivel: true });
add('chefe', 'Night Cavalry (Limgrave, ponte)', p1('Agheel Lake North') || pontos[5]);
add('tali', 'Radagon Icon', p1('Debate Parlor'), { trofeu: true });
add('lendaria', 'Bolt of Gransax', ley[0], { trofeu: true, perdivel: true });
for (let i = 0; i < 14; i++) add('enc', `Leyndell perdível de teste ${i + 1}`, ley[i % ley.length], { perdivel: true });
add('tali', 'Talismã da DLC na Mesa-Redonda', p1('Roundtable Hold'), { dlc: true });
for (const [cat, n] of Object.entries(qtd)) {
  let k = 1;
  while (itens.filter(i => i.categoria === cat).length < n) {
    let j = (itens.length * 97 + k * 13) % pontos.length;
    if (cat === 'scadu' || cat === 'rever') while (pontos[j].camada !== 'dlc') j = (j + 1) % pontos.length;
    add(cat, `${categorias[cat]} de teste ${k++}`, pontos[j]);
  }
}
// distribui precisões: 518 exato, 790 mais próximo, 16 aproximado, 15 sem ponto
const livres = itens.filter(i => i.precisao === 'ponto_mais_proximo' && /de teste/.test(i.nome) && !i.perdivel);
let faltam = 518 - itens.filter(i => i.precisao === 'exato').length, n = 0;
for (const i of livres) {
  if (i.categoria === 'final' || n < 0) continue;
  if (faltam > 0 && i.categoria === 'chefe') { i.precisao = 'exato'; i.x += 25 + (faltam * 7) % 40; i.y += 20 + (faltam * 11) % 40; faltam--; }
}
const resto = livres.filter(i => i.precisao === 'ponto_mais_proximo');
resto.slice(-16).forEach(i => { i.precisao = 'aproximado'; });
resto.slice(-31, -16).forEach(i => Object.assign(i, { precisao: 'sem_ponto', x: null, y: null, camada: null, regiao: null }));

// contornos: grade em torno dos pontos, região = ponto mais próximo
const CEL = 70, RAIO = 420, mapa = {};
function tracar(dentro, W, H, ox, oy) {
  const prox = new Map(), k = (a, b) => a + ',' + b;
  const seg = (a, b, c, d) => { const q = prox.get(k(a, b)) || []; q.push([c, d]); prox.set(k(a, b), q); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dentro(x, y)) {
    if (!dentro(x, y - 1)) seg(x, y, x + 1, y);
    if (!dentro(x + 1, y)) seg(x + 1, y, x + 1, y + 1);
    if (!dentro(x, y + 1)) seg(x + 1, y + 1, x, y + 1);
    if (!dentro(x - 1, y)) seg(x, y + 1, x, y);
  }
  let d = '';
  while (prox.size) {
    const ini = prox.keys().next().value; let at = ini; let pts = [];
    do { const q = prox.get(at); const nx = q.pop(); if (!q.length) prox.delete(at); pts.push(nx); at = k(...nx); } while (at !== ini);
    for (let v = 0; v < 3; v++) pts = pts.flatMap((p, i) => { const o = pts[(i + 1) % pts.length]; return [[p[0] * .75 + o[0] * .25, p[1] * .75 + o[1] * .25], [p[0] * .25 + o[0] * .75, p[1] * .25 + o[1] * .75]]; }).filter((_, i) => v === 0 || i % 2 === 0 || pts.length < 30);
    d += 'M' + pts.map(p => `${Math.round(ox + p[0] * CEL)} ${Math.round(oy + p[1] * CEL)}`).join('L') + 'Z';
  }
  return d;
}
for (const c of ['superficie', 'subterraneo', 'dlc']) {
  const ps = pontos.filter(p => p.camada === c && p.regiao !== 'Roundtable Hold' && p.y < 12000);
  const ox = Math.min(...ps.map(p => p.x)) - 700, oy = Math.min(...ps.map(p => p.y)) - 700;
  const W = Math.ceil((Math.max(...ps.map(p => p.x)) + 700 - ox) / CEL), H = Math.ceil((Math.max(...ps.map(p => p.y)) + 700 - oy) / CEL);
  const g = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = ox + (x + .5) * CEL, wy = oy + (y + .5) * CEL; let m = 1e9, r = null;
    for (const p of ps) { const q = Math.hypot(p.x - wx, p.y - wy); if (q < m) { m = q; r = p.regiao; } }
    g.push(m < RAIO + 90 * Math.sin(wx / 310) * Math.cos(wy / 270) ? r : null);
  }
  const em = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? null : g[y * W + x];
  mapa[c] = {
    contorno: tracar((x, y) => !!em(x, y), W, H, ox, oy),
    regioes: [...new Set(ps.map(p => p.regiao))].map(nome => {
      const q = ps.filter(p => p.regiao === nome);
      return { nome, path: tracar((x, y) => em(x, y) === nome, W, H, ox, oy), x: Math.round(q.reduce((s, p) => s + p.x, 0) / q.length), y: Math.round(q.reduce((s, p) => s + p.y, 0) / q.length) };
    }),
  };
}
fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, 'itens.json'), JSON.stringify(itens));
// usa o mapa de verdade, se já foi pintado
const real = path.join(saida, '../../dados/mapa.json');
if (fs.existsSync(real)) {
  Object.assign(mapa, JSON.parse(fs.readFileSync(real, 'utf8')).mapa);
  for (const m of Object.values(mapa)) fs.copyFileSync(path.join(path.dirname(real), m.terreno.arquivo), path.join(saida, m.terreno.arquivo));
}
fs.writeFileSync(path.join(saida, 'mapa.json'), JSON.stringify({ categorias, mapa }));
fs.copyFileSync(path.join(origem, 'LICENSE'), path.join(saida, 'LICENSE-coordenadas.txt'));
const conta = {}; itens.forEach(i => { conta[i.precisao] = (conta[i.precisao] || 0) + 1; });
console.log(itens.length, conta, 'perdíveis', itens.filter(i => i.perdivel).length, 'fora:', pontos.filter(p => p.y > 12000));
