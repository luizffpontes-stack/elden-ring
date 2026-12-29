const LOTE = 50;
let linhas = [], mostradas = 0, grupoAtual = null;
let pontoAberto = null; // lista de chaves de ponto, ou null para a lista geral

const NOTA_PERDIVEL = 'A maioria vem de quests de personagens ou de trocar lembranças de chefes: cada lembrança dá um item só, a não ser que você a duplique em um mausoléu. O que fica em Leyndell some depois de matar Maliketh. Veja em “Como pegar” antes de avançar. É um alerta, não a lista de tudo que dá para perder.';

function textoLocal(i) {
  if (i.precisao === 'ponto_mais_proximo') return `perto de ${i.local}`;
  return i.local || (i.precisao === 'sem_ponto' ? 'Local não informado na base' : i.regiaoNome);
}
function selos(i) {
  const s = [], onde = textoLocal(i);
  if (onde !== i.nome) s.push(el('span', { class: 'local' }, onde));
  if (i.precisao === 'exato' && !i.suspeito) s.push(el('span', {}, 'ponto exato'));
  if (i.precisao === 'meu') s.push(el('span', {}, `meu item, ${i.tipo.toLowerCase()}`));
  if (i.precisao === 'aproximado') s.push(el('span', { class: 's-aproximado' }, icone('alerta'), 'local aproximado'));
  if (i.precisao === 'sem_ponto') s.push(el('span', {}, 'sem ponto no mapa'));
  if (i.suspeito) s.push(el('span', { class: 's-aproximado' }, icone('alerta'), 'sem pino: coordenada inválida na base'));
  if (i.trofeu) s.push(el('span', {}, icone('trofeu'), 'troféu'));
  if (i.perdivel) s.push(el('span', { class: 's-perdivel' }, icone('alerta'), 'perdível'));
  if (i.dlc) s.push(el('span', { class: 's-dlc' }, 'DLC'));
  return el('span', { class: 'selos' }, s);
}
function linhaItem(i) {
  const feito = marcas.has(i.id), idc = 'c-' + i.id;
  const caixa = el('input', { type: 'checkbox', id: idc, onchange: e => marcar(i.id, e.target.checked) });
  caixa.checked = feito;
  return el('li', { class: 'item' + (feito ? ' feito' : ''), 'data-id': i.id }, caixa,
    el('label', { for: idc }, el('span', { class: 'nome' }, i.nome), selos(i)),
    el('div', { class: 'acoes' },
      i.temPino && el('button', { type: 'button', 'aria-label': `Ver no mapa: ${i.nome}`, onclick: () => verNoMapa(i) }, 'Ver no mapa'),
      i.categoria !== CAT_MEUS && el('a', { href: linkComoPegar(i), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Como pegar: ${i.nome} (abre o Google)` }, 'Como pegar'),
      i.categoria === CAT_MEUS && el('button', { type: 'button', 'aria-label': `Editar: ${i.nome}`, onclick: () => editarMeu(i.id) }, 'Editar')));
}

function montarLinhas() {
  linhas = [];
  const grupo = (titulo, l) => { if (l.length) { linhas.push({ titulo, itens: l }); for (const i of l) linhas.push(i); } };
  if (pontoAberto) {
    const todos = pontoAberto.flatMap(k => pontos.has(k) ? pontos.get(k).itens : []);
    const dentro = todos.filter(i => passaFiltros(i, true)), fora = todos.filter(i => !passaFiltros(i, true));
    if (pontoAberto.length > 1) for (const k of pontoAberto) { const p = pontos.get(k); if (p) grupo(p.nome, p.itens); }
    else { grupo('Neste ponto', dentro); grupo(dentro.length ? 'Fora dos filtros atuais' : 'Neste ponto, fora dos filtros', fora); }
    return;
  }
  const porGrupo = new Map(), f = prefs.filtros, chave = f.grupo === 'regiao' ? i => i.regiaoNome : i => i.categoria;
  for (const k of f.grupo === 'regiao' ? ordemRegiao : ordemCategoria) porGrupo.set(k, []);
  for (const i of itens) if (passaFiltros(i)) { const k = chave(i); if (!porGrupo.has(k)) porGrupo.set(k, []); porGrupo.get(k).push(i); }
  for (const [k, l] of porGrupo) grupo(f.grupo === 'regiao' ? k : nomeCategoria(k), l);
}
function mostrarMais(n = LOTE) {
  const alvo = Math.min(linhas.length, mostradas + n);
  for (; mostradas < alvo; mostradas++) {
    const l = linhas[mostradas];
    if (l.titulo !== undefined) {
      grupoAtual = el('ul');
      const cont = el('span');
      l.contador = cont; contarGrupo(l);
      $('linhas').append(el('section', { class: 'grupo' }, el('h3', {}, l.titulo, cont), grupoAtual));
    } else grupoAtual.append(linhaItem(l));
  }
}
const contarGrupo = l => { if (l.contador) l.contador.textContent = `${num(l.itens.filter(i => marcas.has(i.id)).length)} de ${num(l.itens.length)}`; };

// Refaz a lista. Com manter = true, guarda a rolagem e o que já estava aberto.
function listaMudou(manter = true) {
  const r = $('rolagem'), topo = manter ? r.scrollTop : 0, antes = manter ? mostradas : 0;
  montarLinhas();
  mostradas = 0; grupoAtual = null;
  $('linhas').replaceChildren();
  mostrarMais(Math.max(LOTE, antes));
  if (!linhas.length) $('linhas').append(el('p', { class: 'vazio' }, prefs.filtros.faltando && itens.some(i => passaFiltros(i, true)) ? 'Tudo pego com estes filtros.' : 'Nada encontrado. Tire um filtro ou busque outro nome.'));
  r.scrollTop = topo;
  atualizarTopo();
}
function atualizarTopo() {
  const f = prefs.filtros;
  $('tela-lista').classList.toggle('no-ponto', !!pontoAberto);
  $('topo-lista').hidden = !!pontoAberto; $('topo-ponto').hidden = !pontoAberto;
  if (pontoAberto) {
    const ps = pontoAberto.map(k => pontos.get(k)).filter(Boolean), l = ps.flatMap(p => p.itens), falta = l.filter(i => !marcas.has(i.id)).length;
    const so = ps.length === 1 && ps[0];
    $('titulo-ponto').textContent = so ? (so.forma === 'perto' ? `Perto de ${so.nome}` : so.nome) : plural(ps.length, 'ponto', 'pontos') + ' muito próximos';
    $('sub-ponto').textContent = falta ? `${falta === 1 ? 'Falta' : 'Faltam'} ${falta} de ${l.length}` : `Tudo pego aqui (${l.length})`;
  } else {
    const vis = itens.filter(i => passaFiltros(i, true)), falta = vis.filter(i => !marcas.has(i.id)).length;
    $('resumo').textContent = `${falta === 1 ? 'Falta' : 'Faltam'} ${num(falta)} de ${num(vis.length)}`;
  }
  const n = filtrosAtivos();
  $('b-filtros').classList.toggle('ativo', n > 0);
  $('b-filtros').querySelector('span').textContent = n ? `Filtros (${n})` : 'Filtros';
  $('b-limpar').hidden = !(n || f.busca);
  $('nota-lista').hidden = !(f.perdivel && !pontoAberto);
  $('nota-lista').textContent = NOTA_PERDIVEL;
}

// Uma marca mudou: atualiza só o que precisa, sem perder foco nem rolagem.
function marcaMudou(id) {
  const li = $('linhas').querySelector(`[data-id="${CSS.escape(id)}"]`), feito = marcas.has(id);
  if (li) { li.classList.toggle('feito', feito); li.querySelector('input').checked = feito; }
  if (prefs.filtros.faltando && !pontoAberto) {
    let foco = null;
    if (li && li.contains(document.activeElement)) {
      const todos = [...$('linhas').querySelectorAll('.item')], prox = todos[todos.indexOf(li) + 1] || todos[todos.indexOf(li) - 1];
      foco = prox && prox.dataset.id;
    }
    listaMudou();
    if (foco) { const p = $('linhas').querySelector(`[data-id="${CSS.escape(foco)}"] input`); if (p) p.focus({ preventScroll: true }); }
  } else { linhas.forEach(l => { if (l.titulo !== undefined) contarGrupo(l); }); atualizarTopo(); }
  pinosMudaram();
  if (abaAtual === 'progresso') desenharProgresso();
  if (abaAtual === 'meus') desenharMeus();
}
function filtrosMudaram() {
  pontoAberto = null; destaque = null;
  sincronizarFiltros(); salvarPrefs(); listaMudou(false); pinosMudaram();
}
function sincronizarFiltros() {
  const f = prefs.filtros;
  if ($('busca').value !== f.busca) $('busca').value = f.busca;
  for (const k of ['categoria', 'regiao', 'dlc', 'grupo']) $('f-' + k).value = f[k];
  for (const k of ['faltando', 'trofeu', 'perdivel']) $('f-' + k).setAttribute('aria-pressed', f[k]);
}
function montarFiltros() {
  $('f-categoria').append(new Option('Todas', ''), ...ordemCategoria.map(c => new Option(nomeCategoria(c), c)));
  $('f-regiao').append(new Option('Todas', ''), ...ordemRegiao.map(r => new Option(r, r)));
  // filtro salvo que não existe mais nos dados esconderia tudo sem explicação
  if (prefs.filtros.categoria && !ordemCategoria.includes(prefs.filtros.categoria)) prefs.filtros.categoria = '';
  if (prefs.filtros.regiao && !ordemRegiao.includes(prefs.filtros.regiao)) prefs.filtros.regiao = '';
}
montarFiltros();
let relogioBusca = 0;
$('busca').addEventListener('input', () => { clearTimeout(relogioBusca); relogioBusca = setTimeout(() => { prefs.filtros.busca = $('busca').value; filtrosMudaram(); }, 120); });
let painelAntesBusca = null;
$('busca').addEventListener('focus', () => { if (!telaLarga.matches && matchMedia('(pointer: coarse)').matches) { painelAntesBusca = prefs.painel; definirPainel('lista'); } }); // o teclado cobriria a meia tela
$('busca').addEventListener('keydown', e => { if (e.key === 'Enter') { $('busca').blur(); if (painelAntesBusca) definirPainel(painelAntesBusca === 'mapa' ? 'meio' : painelAntesBusca); painelAntesBusca = null; } });
for (const k of ['categoria', 'regiao', 'dlc', 'grupo']) $('f-' + k).onchange = e => { prefs.filtros[k] = e.target.value; filtrosMudaram(); };
for (const k of ['faltando', 'trofeu', 'perdivel']) $('f-' + k).onclick = () => { prefs.filtros[k] = !prefs.filtros[k]; filtrosMudaram(); };
$('b-limpar').onclick = () => { prefs.filtros = { ...FILTROS_PADRAO, faltando: prefs.filtros.faltando, grupo: prefs.filtros.grupo }; filtrosMudaram(); };
$('b-filtros').onclick = () => {
  const abrir = $('filtros').hidden; $('filtros').hidden = !abrir; $('b-filtros').setAttribute('aria-expanded', abrir);
  if (abrir) $('rolagem').scrollTop = 0;
  if (abrir && !telaLarga.matches && prefs.painel === 'mapa') definirPainel('meio');
};
new IntersectionObserver(e => { if (e.some(x => x.isIntersecting) && mostradas < linhas.length) mostrarMais(); }, { root: $('rolagem'), rootMargin: '900px' }).observe($('sentinela'));
$('rolagem').addEventListener('scroll', () => { const r = $('rolagem'); if (mostradas < linhas.length && r.scrollTop + r.clientHeight > r.scrollHeight - 1200) mostrarMais(); }, { passive: true });

let rolagemGeral = 0, mostradasGeral = 0;
function abrirPontos(ps) {
  if (!pontoAberto) { rolagemGeral = $('rolagem').scrollTop; mostradasGeral = mostradas; }
  pontoAberto = ps.map(p => p.chave);
  destacar(ps.length === 1 ? ps[0].chave : null);
  if (abaAtual !== 'lista') trocarAba('lista');
  if (!telaLarga.matches && prefs.painel === 'mapa') definirPainel('meio');
  listaMudou(false);
  $('titulo-ponto').focus({ preventScroll: true });
}
function fecharPonto() {
  pontoAberto = null; destacar(null);
  mostradas = mostradasGeral;
  listaMudou(true);
  $('rolagem').scrollTop = rolagemGeral;
}
$('b-voltar').onclick = () => { fecharPonto(); $('busca').blur(); };
