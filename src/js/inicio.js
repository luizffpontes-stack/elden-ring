let abaAtual = 'lista';
const DESENHAR = { lista: () => {}, progresso: desenharProgresso, meus: desenharMeus, ajustes: desenharAjustes };
function trocarAba(a) {
  abaAtual = a;
  for (const n of Object.keys(DESENHAR)) $('tela-' + n).hidden = n !== a;
  for (const b of $('abas').children) if (b.dataset.aba === a) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  DESENHAR[a]();
}
$('abas').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.aba === 'lista' && abaAtual === 'lista' && pontoAberto) fecharPonto();
  trocarAba(b.dataset.aba);
  if (!telaLarga.matches && prefs.painel === 'mapa') definirPainel('meio');
});

// --- altura do painel no celular: mapa grande, meio a meio, lista inteira ---
const ALTURAS = { mapa: '134px', meio: '50%', lista: '100%' };
function definirPainel(p, semAnimar) {
  prefs.painel = p; salvarPrefs();
  $('painel').dataset.altura = p;
  $('painel').classList.toggle('anima', !semAnimar);
  $('painel').style.setProperty('--altura-painel', ALTURAS[p]);
  $('area-mapa').inert = p === 'lista' && !telaLarga.matches; // mapa com altura zero não recebe foco
  $('alca').setAttribute('aria-label', p === 'lista' ? 'Reduzir painel e mostrar o mapa' : 'Ampliar painel');
}
{
  const alca = $('alca'); let arr = null, arrastou = false;
  alca.addEventListener('pointerdown', e => { alca.setPointerCapture(e.pointerId); arr = { y: e.clientY, h: $('painel').offsetHeight, max: $('painel').offsetHeight + $('area-mapa').offsetHeight }; arrastou = false; });
  alca.addEventListener('pointermove', e => {
    if (!arr) return;
    if (!arrastou && Math.abs(e.clientY - arr.y) < 6) return;
    arrastou = true;
    $('painel').classList.remove('anima');
    $('painel').style.setProperty('--altura-painel', Math.min(arr.max, Math.max(134, arr.h + arr.y - e.clientY)) + 'px');
  });
  const fim = () => {
    if (arr && arrastou) { const k = $('painel').offsetHeight / arr.max; definirPainel(k > .76 ? 'lista' : k > .34 ? 'meio' : 'mapa'); }
    arr = null;
  };
  alca.addEventListener('pointerup', fim); alca.addEventListener('pointercancel', fim);
  alca.addEventListener('click', () => { if (arrastou) { arrastou = false; return; } definirPainel(prefs.painel === 'meio' ? 'lista' : 'meio'); });
}

function aplicarTema() {
  const t = temaPedido();
  if (t === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t;
  redesenhar();
}
new MutationObserver(aplicarTema).observe(document.documentElement, { attributeFilter: ['data-theme'] });
telaLarga.addEventListener('change', () => definirPainel(prefs.painel, true));
escuroSistema.addEventListener('change', redesenhar);
function aplicarPrefs() { aplicarTema(); definirPainel(prefs.painel, true); trocarCamada(prefs.camada); sincronizarFiltros(); }
function dadosMudaram() { refazerItens(); if (pontoAberto && !pontoAberto.some(k => pontos.has(k))) pontoAberto = null; listaMudou(); pinosMudaram(); if (!(abaAtual === 'meus' && rascunho)) DESENHAR[abaAtual](); }

$('faixa-teste').hidden = !BASE.teste;
aplicarPrefs();
medir();
listaMudou(false);
trocarAba('lista');
if (document.fonts) Promise.all(['700 16px "Alegreya"', '400 16px "Alegreya Sans"', '700 16px "Alegreya Sans"'].map(f => document.fonts.load(f))).then(redesenhar, () => {});

// Pede ao navegador para não descartar os dados. Se negar, nada muda: o backup continua valendo.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (!NUVEM && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

// Leitura do estado, para os testes automáticos.
window.__mapa = {
  icones: () => Object.keys(ICONES),
  centrar: (x, y, s) => { animacao = null; vista = limitar({ x, y, s }); },
  grupos: () => { calcularGrupos(); return grupos.map(g => { const [x, y] = paraTela(g.x, g.y); return { x, y, estado: g.estado, pend: g.pend, total: g.total, forma: g.forma, icone: g.icone, varios: g.varios, solo: !!g.solo, ids: g.pontos.flatMap(p => p.itens.map(i => i.id)) }; }); },
  vista: () => ({ ...vista, camada: prefs.camada, L, A, parada: !animacao }),
  itens: () => itens.map(i => ({ id: i.id, nome: i.nome, nomeEn: i.nomeEn || i.nome, categoria: i.categoria, x: i.x, precisao: i.precisao, temPino: i.temPino, perdivel: i.perdivel })),
};
