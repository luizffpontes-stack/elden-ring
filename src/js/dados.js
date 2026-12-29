const { graca: CAT_GRACA, mausoleu: CAT_MAUSOLEU, chefe: CAT_CHEFE } = BASE.papeis;
const CAT_MEUS = '__meus';
const SEM_REGIAO = 'Sem região';
const nomeCategoria = c => c === CAT_MEUS ? 'Meus itens' : BASE.categorias[c];
// Ícones próprios, em grade de 24: servem ao botão do filtro e ao pino no mapa.
const GLIFOS = {
  chefes: 'M12 3a8 8 0 0 0-8 8c0 3 1.500 4.600 3 5.600V20h10v-3.400c1.500-1 3-2.600 3-5.600a8 8 0 0 0-8-8zM9 11v1M15 11v1M12 20v-3',
  armas: 'M20 4h-4L7.500 12.500l4 4L20 8zM5 12l7 7M4 20l4.500-4.500',
  itens: 'M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM9 3h6l1.500 3L12 9 7.500 6z',
  armaduras: 'M8 4L4 6l1 6 2 1v7h10v-7l2-1 1-6-4-2c-1 2.500-7 2.500-8 0z',
  magias: 'M12 3c.8 5.500 3.500 8.200 9 9-5.500.8-8.200 3.500-9 9-.8-5.500-3.500-8.200-9-9 5.500-.8 8.200-3.500 9-9z',
  melhorias: 'M12 21c-6-2-7-8-7-8 5 0 7 3 7 8zM12 21c6-2 7-8 7-8-5 0-7 3-7 8zM12 12V3M8.500 6.500L12 3l3.500 3.500',
  quests: 'M4 5h16v11h-8l-4 4v-4H4zM12 8v3M12 13v.300',
  locais: 'M12 3v18M12 9C8.500 8.500 7 6 7 4M12 9c3.500-.5 5-3 5-5M12 16c-5-.5-7-4-7-6M12 16c5-.5 7-4 7-6',
  meus: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 8v3',
};

// --- terreno pintado em pergaminho (imagem própria, embutida no arquivo) ---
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
    const b = p.getBBox();
    camadas[c] = {
      contorno: new Path2D(m.contorno),
      regioes: m.regioes.map(r => ({ nome: r.nome, x: r.x, y: r.y, path: new Path2D(r.path) })),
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
  i.textoBusca = semAcento(`${i.nome} ${i.local || ''} ${i.regiao || ''} ${nomeCategoria(i.categoria)}`);
  return i;
}
const itensBase = BASE.itens.map(i => preparar({ ...i }));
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
  const nome = (i.categoria === CAT_CHEFE ? i.nome.replace(/\([^)]*\)/g, ' ') : i.nome).replace(/\s+/g, ' ').trim();
  return 'https://www.google.com/search?q=' + encodeURIComponent(`Elden Ring ${nome} ${i.categoria === 'quest' ? 'quest walkthrough' : 'location'} fextralife`);
}

// --- marcar ---
function marcar(id, sim, semTorrada) {
  if (sim === marcas.has(id)) return;
  if (sim) marcas.add(id); else marcas.delete(id);
  salvarMarcas();
  marcaMudou(id);
  if (!semTorrada) torrada(`${sim ? 'Marcado' : 'Desmarcado'}: ${porId.get(id).nome}`, () => { if (porId.has(id)) marcar(id, !sim, true); listaMudou(); });
}
