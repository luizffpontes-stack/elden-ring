let rascunho = null; // { id?, nome, categoria, camada, x, y }
const novoId = () => 'meu-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

function meusMudaram() {
  refazerItens(); salvarMeus();
  if (pontoAberto && !pontoAberto.some(k => pontos.has(k))) { pontoAberto = null; destaque = null; }
  listaMudou(); pinosMudaram(); desenharMeus();
}
function editarMeu(id) {
  const m = meus.find(i => i.id === id);
  if (!m) return;
  rascunho = { ...m };
  trocarAba('meus');
  $('tela-meus').scrollTop = 0;
}
function excluirMeu(id) {
  const pos = meus.findIndex(i => i.id === id), item = meus[pos], tinha = marcas.has(id);
  meus = meus.filter(i => i.id !== id);
  if (rascunho && rascunho.id === id) rascunho = null;
  if (tinha) { marcas.delete(id); salvarMarcas(); }
  meusMudaram();
  torrada(`Excluído: ${item.nome}`, () => {
    if (meus.some(i => i.id === id)) return;
    meus = [...meus.slice(0, pos), item, ...meus.slice(pos)];
    if (tinha) { marcas.add(id); salvarMarcas(); }
    meusMudaram();
  });
}
function descreverPonto(p) {
  const perto = pontos.get(`${p.camada}:${p.x},${p.y}`);
  return `${CAMADAS[p.camada]}, ${perto ? perto.nome : nomeRegiao(regiaoEm(p.camada, p.x, p.y) || 'fora das regiões')}`;
}
function desenharMeus() {
  const t = $('tela-meus');
  if (!rascunho) {
    t.replaceChildren(el('h2', {}, 'Meus itens'),
      el('p', {}, 'Falta algo na lista, como um material, um mercador ou uma peça avulsa? Cadastre aqui e escolha o ponto no mapa.'),
      el('div', { class: 'botoes' }, el('button', { type: 'button', class: 'forte', id: 'b-novo', onclick: () => { rascunho = { nome: '', categoria: CATEGORIAS_MEUS[0], camada: null, x: null, y: null }; desenharMeus(); $('m-nome').focus(); } }, 'Cadastrar item')),
      el('ul', {}, meus.map(m => {
        const li = linhaItem(porId.get(m.id));
        li.querySelector('input').id = 'm-' + m.id; li.querySelector('label').htmlFor = 'm-' + m.id;
        li.querySelector('.acoes').append(el('button', { type: 'button', class: 'perigo', 'aria-label': `Excluir: ${m.nome}`, onclick: () => excluirMeu(m.id) }, 'Excluir'));
        return li;
      })));
    return;
  }
  const r = rascunho, erro = el('p', { class: 'erro', role: 'alert' });
  const nome = el('input', { type: 'text', id: 'm-nome', maxlength: 120, autocomplete: 'off', oninput: e => { r.nome = e.target.value; } });
  nome.value = r.nome;
  const cat = el('select', { id: 'm-cat', onchange: e => { r.categoria = e.target.value; } }, CATEGORIAS_MEUS.map(c => el('option', { value: c }, c)));
  cat.value = r.categoria;
  t.replaceChildren(el('h2', {}, r.id ? 'Editar item' : 'Cadastrar item'),
    el('form', { class: 'formulario', onsubmit: e => {
      e.preventDefault();
      if (!r.nome.trim()) { erro.textContent = 'Escreva o nome do item.'; nome.focus(); return; }
      if (r.x === null) { erro.textContent = 'Escolha o ponto no mapa.'; return; }
      const novo = limparMeu({ ...r, id: r.id || novoId() }), existe = meus.some(i => i.id === novo.id);
      meus = existe ? meus.map(i => i.id === novo.id ? novo : i) : [...meus, novo];
      rascunho = null; meusMudaram();
      torrada(`Salvo: ${novo.nome}`);
    } },
    el('label', {}, 'Nome', nome), el('label', {}, 'Categoria', cat),
    el('div', {}, el('p', { id: 'm-ponto' }, r.x === null ? 'Nenhum ponto escolhido.' : `Ponto: ${descreverPonto(r)}`),
      el('div', { class: 'botoes' }, el('button', { type: 'button', class: 'leve', id: 'b-escolher', onclick: iniciarEscolha }, r.x === null ? 'Escolher no mapa' : 'Mudar o ponto'))),
    erro,
    el('div', { class: 'botoes' }, el('button', { type: 'submit', class: 'forte' }, 'Salvar item'), el('button', { type: 'button', class: 'leve', onclick: () => { rascunho = null; desenharMeus(); } }, 'Cancelar'))));
}

function iniciarEscolha() {
  escolhendo = { painel: prefs.painel, ponto: null };
  $('torrada').hidden = true; // cobriria os botões de escolha
  $('mira').hidden = false; $('barra-escolha').hidden = false; $('mapa-vazio').hidden = true;
  $('painel').inert = true; $('abas').inert = true;
  if (!telaLarga.matches) definirPainel('mapa', true);
  medir();
  if (rascunho.x !== null) { if (prefs.camada !== rascunho.camada) trocarCamada(rascunho.camada); irPara({ x: rascunho.x, y: rascunho.y, s: Math.max(vista.s, .4) }); }
  atualizarEscolha();
  $('b-usar-ponto').focus({ preventScroll: true });
}
function atualizarEscolha() {
  let perto = null, d = 12 / vista.s;
  for (const p of pontos.values()) if (p.camada === prefs.camada) { const q = Math.hypot(p.x - vista.x, p.y - vista.y); if (q < d) { d = q; perto = p; } }
  escolhendo.ponto = perto ? { camada: prefs.camada, x: perto.x, y: perto.y } : { camada: prefs.camada, x: Math.round(vista.x), y: Math.round(vista.y) };
  $('texto-escolha').textContent = `Arraste até a mira ficar no lugar. Agora: ${descreverPonto(escolhendo.ponto)}.`;
}
function encerrarEscolha(usar) {
  if (usar) {
    if (animacao) { definirVista(animacao.ate); animacao = null; }
    Object.assign(rascunho, escolhendo.ponto);
  }
  const p = escolhendo.painel;
  escolhendo = null;
  $('mira').hidden = true; $('barra-escolha').hidden = true;
  $('painel').inert = false; $('abas').inert = false;
  definirPainel(p === 'mapa' ? 'meio' : p);
  pinosMudaram(); desenharMeus();
  $('b-escolher').focus({ preventScroll: true });
}
$('b-usar-ponto').onclick = () => encerrarEscolha(true);
$('b-cancelar-ponto').onclick = () => encerrarEscolha(false);
