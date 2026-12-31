const { graca: CAT_GRACA, mausoleu: CAT_MAUSOLEU, chefe: CAT_CHEFE } = BASE.papeis;
const CAT_MEUS = '__meus';
const SEM_REGIAO = 'Sem região';
const PT = BASE.nomes; // nomes oficiais em português; ids, regiões salvas e buscas antigas seguem valendo em inglês
const nomeRegiao = r => PT.regioes[r] || r;
const nomeCategoria = c => c === CAT_MEUS ? 'Meus itens' : BASE.categorias[c];

// --- terreno pintado (imagem própria, embutida no arquivo) ---
function carregarTerreno(t) {
  const img = new Image(), o = { ...t, url: null, img, pronto: false };
  img.onload = () => { o.pronto = true; terreno.chave = ''; redesenhar(); };
  img.src = t.url;
  return o;
}
// --- geometria das camadas ---
const ctxTeste = document.createElement('canvas').getContext('2d');
const camadas = {};
{
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;visibility:hidden');
  document.body.append(svg);
  for (const c of Object.keys(CAMADAS)) {
    const m = BASE.mapa[c], p = document.createElementNS(NS, 'path');
    p.setAttribute('d', m.contorno + m.regioes.map(r => r.path).join(''));
    svg.append(p);
    const b = p.getBBox(), caixa = r => { p.setAttribute('d', r.path); const q = p.getBBox(); return { x0: q.x, y0: q.y, x1: q.x + q.width, y1: q.y + q.height }; };
    camadas[c] = {
      contorno: new Path2D(m.contorno),
      regioes: m.regioes.map(r => ({ nome: r.nome, bioma: r.bioma, x: r.x, y: r.y, path: new Path2D(r.path), limites: caixa(r) })),
      limites: { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height },
      divisas: new Path2D(m.divisas || ''), terreno: m.terreno ? carregarTerreno(m.terreno) : null,
    };
  }
  svg.remove();
}
// --- itens ---
const MARGEM_LIMITE = 1500; // além disso, a coordenada da base está claramente errada
function foraDoMapa(i) {
  const l = camadas[i.camada].limites;
  return i.x < l.x0 - MARGEM_LIMITE || i.x > l.x1 + MARGEM_LIMITE || i.y < l.y0 - MARGEM_LIMITE || i.y > l.y1 + MARGEM_LIMITE;
}
function preparar(i) {
  i.temPino = i.x !== null && Object.hasOwn(camadas, i.camada) && !foraDoMapa(i);
  i.suspeito = i.x !== null && !i.temPino;
  i.chavePonto = i.temPino ? `${i.camada}:${i.x},${i.y}` : null;
  i.regiaoNome = i.regiao || SEM_REGIAO;
  i.textoBusca = semAcento(`${i.nome} ${i.local || ''} ${i.regiao || ''} ${nomeRegiao(i.regiao || '')} ${i.emIngles || ''} ${nomeCategoria(i.categoria)}`);
  return i;
}
const itensBase = BASE.itens.map(i => preparar({ ...i, nome: PT.itens[i.id] || i.nome, local: PT.locais[i.local] || i.local, nomeEn: i.nome, emIngles: `${i.nome} ${i.local || ''}` }));
const GRUPOS = BASE.grupos.map(g => ({ ...g, cats: g.cats.filter(c => itensBase.some(i => i.categoria === c)) })).filter(g => g.cats.length);
{ // categoria sem grupo não pode sumir do filtro
  const soltas = Object.keys(BASE.categorias).filter(c => itensBase.some(i => i.categoria === c) && !GRUPOS.some(g => g.cats.includes(c)));
  if (soltas.length) GRUPOS.push({ id: 'outros', nome: 'Outros', cats: soltas });
  GRUPOS.push({ id: 'meus', nome: 'Meus', cats: [CAT_MEUS] });
}
const ordemCategoria = GRUPOS.flatMap(g => g.cats);
const grupoDe = Object.fromEntries(GRUPOS.flatMap(g => g.cats.map(c => [c, g.id])));
const ordemRegiao = [...new Set([...Object.values(BASE.mapa).flatMap(m => m.regioes.map(r => r.nome)), ...itensBase.map(i => i.regiaoNome)])]
  .filter(r => r !== SEM_REGIAO && itensBase.some(i => i.regiaoNome === r)).concat(SEM_REGIAO);

let itens = [], porId = new Map(), pontos = new Map();
function regiaoEm(camada, x, y) {
  const r = camadas[camada].regioes.find(r => ctxTeste.isPointInPath(r.path, x, y));
  return r ? r.nome : null;
}
function refazerItens() {
  const proprios = meus.map(m => {
    const vizinho = itensBase.find(i => i.chavePonto === `${m.camada}:${m.x},${m.y}`);
    return preparar({ ...m, tipo: m.categoria, categoria: CAT_MEUS, local: vizinho ? nomeDoPonto([vizinho]) : m.camada === 'dlc' ? 'DLC' : CAMADAS[m.camada],
      regiao: vizinho ? vizinho.regiao : regiaoEm(m.camada, m.x, m.y), precisao: 'meu', trofeu: false, perdivel: false, dlc: m.camada === 'dlc' });
  });
  itens = itensBase.concat(proprios);
  porId = new Map(itens.map(i => [i.id, i]));
  pontos = new Map();
  for (const i of itens) if (i.temPino) {
    let p = pontos.get(i.chavePonto);
    if (!p) pontos.set(i.chavePonto, p = { chave: i.chavePonto, camada: i.camada, x: i.x, y: i.y, itens: [] });
    p.itens.push(i);
  }
  for (const p of pontos.values()) {
    p.nome = nomeDoPonto(p.itens);
    p.forma = p.itens.some(i => i.precisao === 'exato' || i.precisao === 'meu') ? 'exato' : p.itens.some(i => i.precisao === 'ponto_mais_proximo') ? 'perto' : 'aproximado';
  }
}
function nomeDoPonto(l) {
  const g = l.find(i => i.categoria === CAT_GRACA);
  if (g) return g.nome;
  const perto = l.find(i => i.precisao === 'ponto_mais_proximo' && i.local);
  return perto ? perto.local : l.length === 1 ? l[0].nome : l[0].local || l[0].nome;
}
refazerItens();

// --- filtros ---
function passaFiltros(i, ignorarFaltando) {
  const f = prefs.filtros;
  if (f.categorias.length && !f.categorias.includes(i.categoria)) return false;
  if (f.regiao && i.regiaoNome !== f.regiao) return false;
  if (f.dlc !== 'todos' && i.dlc !== (f.dlc === 'dlc')) return false;
  if (f.trofeu && !i.trofeu) return false;
  if (f.perdivel && !i.perdivel) return false;
  if (!ignorarFaltando && f.faltando && marcas.has(i.id)) return false;
  if (f.busca) { const t = semAcento(f.busca).trim().split(/\s+/); if (!t.every(p => i.textoBusca.includes(p))) return false; }
  return true;
}
const filtrosAtivos = () => { const f = prefs.filtros; return [f.categorias.length, f.regiao, f.dlc !== 'todos', f.trofeu, f.perdivel].filter(Boolean).length; };

function linkComoPegar(i) {
  const nome = (i.categoria === CAT_CHEFE ? i.nomeEn.replace(/\([^)]*\)/g, ' ') : i.nomeEn).replace(/\s+/g, ' ').trim();
  return 'https://www.google.com/search?q=' + encodeURIComponent(`Elden Ring ${nome} ${i.categoria === 'quest' ? 'quest walkthrough' : 'location'} fextralife`);
}

// --- marcar ---
function marcar(id, sim, semTorrada) {
  if (sim === marcas.has(id)) return;
  if (sim) marcas.add(id); else marcas.delete(id);
  salvarMarcas();
  marcaMudou(id);
  if (sim) cravar(porId.get(id));
  if (!semTorrada) torrada(`${sim ? 'Marcado' : 'Desmarcado'}: ${porId.get(id).nome}`, () => { if (porId.has(id)) marcar(id, !sim, true); listaMudou(); });
}
