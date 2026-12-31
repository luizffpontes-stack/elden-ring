const contaTotal = i => i.categoria !== CAT_GRACA && i.categoria !== CAT_MAUSOLEU && i.categoria !== CAT_MEUS;
const placar = l => ({ feito: l.filter(i => marcas.has(i.id)).length, total: l.length });
const barra = p => { const i = el('i'); i.style.width = p.total ? p.feito / p.total * 100 + '%' : '0'; return el('span', { class: 'barra', 'aria-hidden': 'true' }, i); };
const pct = p => !p.total ? 0 : p.feito === p.total ? 100 : Math.min(99.9, Math.floor(p.feito / p.total * 1000) / 10);

function desenharProgresso() {
  const t = $('tela-progresso'), topo = t.scrollTop;
  const base = itens.filter(i => contaTotal(i) && !i.dlc), dlc = itens.filter(i => contaTotal(i) && i.dlc);
  const bloco = (nome, l) => { const p = placar(l), tr = placar(l.filter(i => i.trofeu)); return el('div', {}, el('h2', {}, nome), el('strong', {}, num(pct(p)) + '%'), barra(p), el('p', {}, `${num(p.feito)} de ${num(p.total)} itens`), tr.total ? el('p', {}, `${num(tr.feito)} de ${num(tr.total)} de troféu`) : null); };
  const celula = l => { const p = placar(l); return el('td', { class: p.total && p.feito === p.total ? 'td-ok' : null }, p.total ? [`${num(p.feito)}/${num(p.total)}`, barra(p)] : '–'); };
  const tabela = (cab, grupos, f) => el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, cab), el('th', { scope: 'col' }, 'Base'), el('th', { scope: 'col' }, 'DLC'))),
    el('tbody', {}, grupos.map(g => {
      const l = f(g.id);
      return l.length ? el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', 'aria-label': `Ver na lista: ${g.nome}`, onclick: g.abrir }, g.icone && desenho(g.icone), g.nome)), celula(l.filter(i => !i.dlc)), celula(l.filter(i => i.dlc))) : null;
    })));
  const abrir = f => () => { prefs.filtros = { ...FILTROS_PADRAO, faltando: prefs.filtros.faltando, grupo: prefs.filtros.grupo, ...f }; trocarAba('lista'); filtrosMudaram(); };
  const contaGrupo = g => g.cats.some(c => ![CAT_GRACA, CAT_MAUSOLEU, CAT_MEUS].includes(c));
  const cats = l => l.map(c => ({ id: c, icone: c, nome: nomeCategoria(c), abrir: abrir({ categorias: [c] }) }));
  t.replaceChildren(
    el('div', { class: 'totais' }, bloco('Jogo base', base), bloco('DLC', dlc)),
    el('h2', {}, 'Resumo'),
    tabela('Tipo', GRUPOS.filter(contaGrupo).map(g => ({ id: g.id, icone: ICONE_GRUPO[g.id], nome: g.nome, abrir: abrir({ categorias: g.cats }) })), id => itens.filter(i => contaTotal(i) && grupoDe[i.categoria] === id)),
    ...GRUPOS.filter(g => contaGrupo(g) && g.cats.length > 1).flatMap(g => [el('h2', {}, g.nome), tabela('Categoria', cats(g.cats), c => itens.filter(i => i.categoria === c))]),
    el('h2', {}, 'Por região'),
    tabela('Região', ordemRegiao.map(r => ({ id: r, nome: nomeRegiao(r), abrir: abrir({ regiao: r }) })), r => itens.filter(i => contaTotal(i) && i.regiaoNome === r)),
    el('h2', {}, 'Fora do total'),
    el('p', {}, 'Estes têm contador próprio e não entram nas porcentagens.'),
    tabela('Contador', cats([CAT_GRACA, CAT_MAUSOLEU, CAT_MEUS]), c => itens.filter(i => i.categoria === c)));
  t.scrollTop = topo;
}
