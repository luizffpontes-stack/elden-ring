const NOME_APP = 'mapa-elden-ring';
function montarBackup() {
  return { app: NOME_APP, formato: VERSAO, exportado: new Date().toISOString(), marcas: [...marcas].sort(), meus, prefs };
}
function exportar() {
  if (NUVEM) { baixarNaNuvem(`elden-ring-backup-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify(montarBackup(), null, 1)); return; }
  const url = URL.createObjectURL(new Blob([JSON.stringify(montarBackup(), null, 1)], { type: 'application/json' }));
  const d = new Date(), dois = n => String(n).padStart(2, '0');
  const a = el('a', { href: url, download: `elden-ring-backup-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}-${dois(d.getHours())}${dois(d.getMinutes())}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  torrada('Backup enviado para os downloads do navegador.');
}
function lerBackup(texto) {
  let o;
  try { o = JSON.parse(texto); } catch (e) { throw new Error('O arquivo não é um JSON válido.'); }
  if (!o || typeof o !== 'object' || o.app !== NOME_APP) throw new Error('O arquivo não é um backup deste app.');
  if (!Number.isInteger(o.formato) || o.formato < 1) throw new Error('O backup não informa a versão do formato.');
  if (o.formato > VERSAO) throw new Error('O backup veio de uma versão mais nova do app. Atualize a página e tente de novo.');
  if (!marcasValidas(o.marcas)) throw new Error('A lista de marcações do backup está danificada.');
  if (!meusValidos(o.meus)) throw new Error('A lista de itens próprios do backup está danificada.');
  return { marcas: o.marcas, meus: o.meus.map(limparMeu), prefs: o.prefs && typeof o.prefs === 'object' ? prefsValidas(o.prefs) : null, exportado: o.exportado };
}
function aplicarEstado(m, me, p) {
  marcas = new Set(m); meus = me; rascunho = null; pontoAberto = null; destaque = null; animacao = null;
  if (p) prefs = prefsValidas(p);
  refazerItens();
  const ok = [salvarMarcas(), salvarMeus()].every(Boolean);
  if (p) { aplicarPrefs(); salvarPrefs(true); }
  dadosMudaram();
  return ok;
}
const copiaEstado = () => JSON.parse(JSON.stringify({ m: [...marcas], me: meus, p: prefs }));
function trocarEstado(m, me, p, texto) {
  const antes = copiaEstado(), ok = aplicarEstado(m, me, p);
  torrada(ok || NUVEM ? texto : `${texto} Mas não consegui salvar neste navegador.`, () => aplicarEstado(antes.m, antes.me, p ? antes.p : null));
}
async function importar(arquivo) {
  let b;
  try { b = lerBackup(await arquivo.text()); } catch (e) {
    dialogo('Não importei nada', [el('p', {}, e.message), el('p', {}, 'Suas marcações continuam como estavam.')], [{ texto: 'Fechar', classe: 'forte' }]);
    return;
  }
  const idsBackup = new Set([...itensBase.map(i => i.id), ...b.meus.map(i => i.id), ...meus.map(i => i.id)]);
  const estranhas = b.marcas.filter(i => !idsBackup.has(i)).length, novas = b.marcas.filter(i => !marcas.has(i)).length, data = new Date(b.exportado);
  const linha = (m, i) => `${plural(m, 'marcação', 'marcações')} e ${plural(i, 'item próprio', 'itens próprios')}`;
  dialogo('Importar backup', [
    el('p', {}, `No arquivo${isNaN(data) ? '' : ` (${data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })})`}: ${linha(b.marcas.length, b.meus.length)}.`),
    el('p', {}, `Neste navegador: ${linha(marcas.size, meus.length)}.`),
    estranhas ? el('p', {}, `${plural(estranhas, 'marcação é', 'marcações são')} de itens que esta versão não conhece. Elas ficam guardadas.`) : null,
    el('p', {}, `Mesclar soma as ${novas} marcações que faltam aqui e não desmarca nada. Se um item próprio existir nos dois, vale o do arquivo.`),
    el('p', {}, 'Substituir troca tudo pelo conteúdo do arquivo.')].filter(Boolean), [
    { texto: 'Mesclar', classe: 'forte', acao: () => {
      const m = new Map(meus.map(i => [i.id, i])); b.meus.forEach(i => m.set(i.id, i));
      trocarEstado([...marcas, ...b.marcas], [...m.values()], null, 'Backup mesclado.');
    } },
    { texto: 'Substituir', acao: () => trocarEstado(b.marcas, b.meus, b.prefs, 'Backup restaurado.') },
    { texto: 'Cancelar' }]);
}

function desenharAjustes() {
  const arq = el('input', { type: 'file', accept: '.json,application/json', id: 'arquivo', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); } });
  const semPonto = itensBase.filter(i => i.precisao === 'sem_ponto').length, susp = itensBase.filter(i => i.suspeito).length;
  $('tela-ajustes').replaceChildren(el('div', { class: 'corpo-texto' },
    el('h2', {}, 'Backup'),
    NUVEM ? el('p', { id: 'estado-nuvem' }, nuvem.estado) : null,
    el('p', {}, NUVEM ? `Você tem ${plural(marcas.size, 'marcação', 'marcações')}. Elas acompanham sua conta Claude em qualquer aparelho. Exporte um backup de vez em quando.` : `Você tem ${plural(marcas.size, 'marcação', 'marcações')} neste navegador. Limpar os dados do navegador apaga tudo: exporte de vez em quando.`),
    el('div', { class: 'botoes' }, el('button', { type: 'button', class: 'forte', id: 'b-exportar', onclick: exportar }, 'Exportar backup'), el('button', { type: 'button', class: 'leve', id: 'b-importar', onclick: () => arq.click() }, 'Importar backup'), arq),
    el('button', { type: 'button', class: 'perigo', style: 'padding:0', id: 'b-apagar', onclick: () => dialogo('Apagar tudo?', [el('p', {}, `Isso remove ${plural(marcas.size, 'marcação', 'marcações')} e ${plural(meus.length, 'item próprio', 'itens próprios')} ${NUVEM ? 'da sua conta' : 'deste navegador'}.`)], [{ texto: 'Apagar tudo', classe: 'leve perigo', acao: () => trocarEstado([], [], null, 'Tudo apagado.') }, { texto: 'Cancelar', classe: 'forte' }]) }, 'Apagar marcações e itens próprios'),
    el('h2', {}, 'Tema'),
    el('div', { class: 'opcoes', role: 'group', 'aria-label': 'Tema' }, [['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([v, n]) =>
      el('button', { type: 'button', 'aria-pressed': String(prefs.tema === v), onclick: e => { prefs.tema = v; aplicarTema(); salvarPrefs(); for (const b of e.target.parentNode.children) b.setAttribute('aria-pressed', b === e.target); } }, n))),
    el('h2', {}, 'Sobre'),
    el('p', {}, `A base tem ${num(itensBase.length)} registros. Ela não cobre tudo: consumíveis, materiais, mercadores e peças avulsas de armadura ficam de fora. Cadastre os que quiser em Meus itens.`),
    el('p', {}, `Só ${num(itensBase.filter(i => i.precisao === 'exato' && i.temPino).length)} pinos são exatos. Os outros marcam o Local de Graça ou a masmorra mais próxima. Nas armaduras, o ponto é o lugar que a fonte cita, sempre aproximado. ${plural(semPonto, 'item não tem', 'itens não têm')} ponto no mapa porque as fontes não dão a coordenada do lugar.${susp ? ` ${susp} com coordenada inválida na base ${susp === 1 ? 'aparece' : 'aparecem'} só na lista.` : ''}`),
    el('p', {}, `Perdíveis são um alerta, não uma garantia: ${num(itensBase.filter(i => i.perdivel).length)} estão marcados. O que ficar em Leyndell deve ser pego antes de matar Maliketh.`),
    el('p', {}, 'O mapa é um desenho próprio, gerado a partir das posições. Contornos e marcos seguem os do jogo, sem usar imagens dele. Projeto pessoal, sem ligação com FromSoftware ou Bandai Namco.'),
    el('p', {}, 'Coordenadas: ', el('a', { href: 'https://github.com/CreateDDy/EldenRing_MapInteractive', target: '_blank', rel: 'noopener noreferrer' }, 'CreateDDy/EldenRing_MapInteractive'), ', licença MIT. Nomes em português: textos do jogo em ', el('a', { href: 'https://github.com/soarqin/ERTools', target: '_blank', rel: 'noopener noreferrer' }, 'soarqin/ERTools'), '; o que o jogo não nomeia foi traduzido por nós. Listas de itens e chefes: ', el('a', { href: 'https://github.com/Gobluebro/Elden-Ring-Checklist', target: '_blank', rel: 'noopener noreferrer' }, 'Gobluebro/Elden-Ring-Checklist'), ', licença MIT. Região, graça mais próxima e avisos de perdível: ', el('a', { href: 'https://game-checklists.com/elden-ring/', target: '_blank', rel: 'noopener noreferrer' }, 'game-checklists.com'), '. Letras: Alegreya e Alegreya Sans, de Juan Pablo del Peral (Huerta Tipográfica), licença OFL 1.1.'),
    el('details', {}, el('summary', {}, 'Licenças das fontes'), el('pre', {}, BASE.licenca))));
}
