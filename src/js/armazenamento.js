// Três chaves separadas no localStorage, cada uma { versao, dados }.
const VERSAO = 1;
const PREFIXO = BASE.teste ? 'mapa-elden-ring-teste.' : 'mapa-elden-ring.';
const CHAVES = { marcas: PREFIXO + 'marcas', meus: PREFIXO + 'meus', prefs: PREFIXO + 'prefs' };
const ultimoTexto = {};       // o que este app leu ou gravou por último em cada chave
const bloqueadas = new Set(); // chaves que não podem ser sobrescritas sem perder dados
let falhouSalvar = false;
const NUVEM = !!(window.claude && typeof window.claude.use === 'function'); // aberto como página do Claude

const CATEGORIAS_MEUS = ['Arma', 'Armadura', 'Cookbook', 'Gesto', 'Outro'];
const CAMADAS = { superficie: 'Superfície', subterraneo: 'Subterrâneo', dlc: 'DLC' };
const FILTROS_PADRAO = { busca: '', categorias: [], regiao: '', dlc: 'todos', grupo: 'categoria', faltando: false, trofeu: false, perdivel: false };

function prefsValidas(p) {
  p = p && typeof p === 'object' ? p : {};
  const f = p.filtros && typeof p.filtros === 'object' ? p.filtros : {};
  const vistas = {};
  for (const c of Object.keys(CAMADAS)) {
    const v = p.vistas && p.vistas[c];
    vistas[c] = v && [v.x, v.y, v.s].every(Number.isFinite) && v.s > 0 ? { x: v.x, y: v.y, s: v.s } : null;
  }
  const um = (v, op, pad) => op.includes(v) ? v : pad;
  return {
    tema: um(p.tema, ['auto', 'claro', 'escuro'], 'auto'),
    camada: um(p.camada, Object.keys(CAMADAS), 'superficie'),
    painel: um(p.painel, ['mapa', 'meio', 'lista'], 'meio'),
    vistas,
    filtros: {
      busca: typeof f.busca === 'string' ? f.busca.slice(0, 100) : '',
      categorias: Array.isArray(f.categorias) ? f.categorias.filter(c => typeof c === 'string') : typeof f.categoria === 'string' && f.categoria ? [f.categoria] : [], // antes era uma só
      regiao: typeof f.regiao === 'string' ? f.regiao : '',
      dlc: um(f.dlc, ['todos', 'base', 'dlc'], 'todos'), grupo: um(f.grupo, ['categoria', 'regiao'], 'categoria'),
      faltando: f.faltando === true, trofeu: f.trofeu === true, perdivel: f.perdivel === true,
    },
  };
}
const marcasValidas = m => Array.isArray(m) && m.every(i => typeof i === 'string' && i.length > 0 && i.length < 200);
function meuValido(i) {
  if (!i || typeof i !== 'object' || typeof i.id !== 'string' || !i.id.startsWith('meu-') || i.id.length > 100) return false;
  if (typeof i.nome !== 'string' || !i.nome.trim() || i.nome.length > 120 || !CATEGORIAS_MEUS.includes(i.categoria)) return false;
  return Number.isFinite(i.x) && Number.isFinite(i.y) && Object.hasOwn(CAMADAS, i.camada);
}
const meusValidos = l => Array.isArray(l) && l.every(meuValido) && new Set(l.map(i => i.id)).size === l.length;
const limparMeu = i => ({ id: i.id, nome: i.nome.trim(), categoria: i.categoria, camada: i.camada, x: i.x, y: i.y });
const VALIDAR = { marcas: marcasValidas, meus: meusValidos, prefs: p => !!p && typeof p === 'object' };

const avisos = {};
function avisar(tipo, texto) {
  if (NUVEM && tipo === 'salvar') return; // lá quem guarda é a conta (nuvem.js)
  if (texto) avisos[tipo] = texto; else delete avisos[tipo];
  const t = Object.values(avisos).join(' ');
  $('aviso-salvar').textContent = t;
  $('aviso-salvar').hidden = !t;
}

function ler(nome) {
  let texto;
  try { texto = localStorage.getItem(CHAVES[nome]); } catch (e) {
    avisar('salvar', 'Este navegador bloqueou o salvamento. As marcações somem ao fechar a página: exporte um backup em Ajustes.');
    falhouSalvar = true;
    return null;
  }
  ultimoTexto[nome] = texto;
  if (texto === null) return null;
  let o = null;
  try { o = JSON.parse(texto); } catch (e) { /* tratado abaixo */ }
  if (o && Number.isInteger(o.versao) && o.versao > VERSAO) {
    bloqueadas.add(nome);
    avisar('versao', 'Seus dados foram salvos por uma versão mais nova do app. Recarregue a página. Até lá, nada novo será salvo.');
    return null;
  }
  if (o && o.versao === VERSAO && VALIDAR[nome](o.dados)) return o.dados;
  // Conteúdo ilegível: guarda uma cópia antes de seguir. Sem cópia, não sobrescreve.
  try { localStorage.setItem(`${CHAVES[nome]}.ilegivel.${Date.now()}`, texto); } catch (e) { bloqueadas.add(nome); }
  avisar('leitura', 'Parte dos dados salvos estava ilegível. Guardei uma cópia neste navegador. Se você tem um backup, importe em Ajustes.');
  return null;
}

// Se outra aba gravou depois da última leitura, aplica sobre o disco só o que mudou aqui.
function juntarComDisco(nome) {
  const disco = localStorage.getItem(CHAVES[nome]), antes = ultimoTexto[nome];
  if (disco === null || disco === antes) return;
  let base = [];
  try { const o = JSON.parse(antes); if (o && o.versao === VERSAO && VALIDAR[nome](o.dados)) base = o.dados; } catch (e) { /* sem base: só soma */ }
  const d = ler(nome);
  if (!d) return;
  if (nome === 'marcas') {
    const novas = [...marcas].filter(i => !base.includes(i)), tiradas = new Set(base.filter(i => !marcas.has(i)));
    marcas = new Set([...d.filter(i => !tiradas.has(i)), ...novas]);
  } else {
    const era = new Map(base.map(i => [i.id, JSON.stringify(limparMeu(i))])), aqui = new Set(meus.map(i => i.id)), r = new Map(d.map(i => [i.id, limparMeu(i)]));
    for (const id of era.keys()) if (!aqui.has(id)) r.delete(id);
    for (const i of meus) if (era.get(i.id) !== JSON.stringify(limparMeu(i))) r.set(i.id, i);
    meus = [...r.values()];
  }
  setTimeout(dadosMudaram, 0);
}
function gravar(nome, dados) {
  if (NUVEM && nome !== 'prefs') agendarNuvem();
  if (bloqueadas.has(nome)) return false;
  if (nome !== 'prefs') {
    try { juntarComDisco(nome); } catch (e) { /* a gravação abaixo avisa */ }
    if (bloqueadas.has(nome)) return false;
    dados = paraGravar(nome);
  }
  const texto = JSON.stringify({ versao: VERSAO, dados });
  try {
    localStorage.setItem(CHAVES[nome], texto);
    if (localStorage.getItem(CHAVES[nome]) !== texto) throw new Error('gravação não confirmada');
    ultimoTexto[nome] = texto;
    if (falhouSalvar) { // voltou a funcionar: grava o resto que ficou só na memória
      falhouSalvar = false; avisar('salvar', '');
      for (const n of Object.keys(CHAVES)) if (n !== nome) gravar(n, paraGravar(n));
    }
    return !falhouSalvar;
  } catch (e) {
    falhouSalvar = true;
    avisar('salvar', 'Não consegui salvar neste navegador. Exporte um backup em Ajustes antes de fechar a página.');
    return false;
  }
}
const paraGravar = n => n === 'marcas' ? [...marcas].sort() : n === 'meus' ? meus : prefs;
const salvarMarcas = () => gravar('marcas', paraGravar('marcas'));
const salvarMeus = () => gravar('meus', meus);
let relogioPrefs = 0;
function salvarPrefs(ja) {
  clearTimeout(relogioPrefs);
  if (ja === true) { relogioPrefs = 0; gravar('prefs', prefs); } else relogioPrefs = setTimeout(() => { relogioPrefs = 0; gravar('prefs', prefs); }, 400);
}

let marcas = new Set(ler('marcas') || []);
let meus = (ler('meus') || []).map(limparMeu);
let prefs = prefsValidas(ler('prefs'));

// Outra aba (ou esta, acordando no celular) pode ter dados mais novos no disco.
function sincronizar() {
  if (falhouSalvar) return;
  let mudou = false;
  for (const n of ['marcas', 'meus']) {
    let t;
    try { t = localStorage.getItem(CHAVES[n]); } catch (e) { return; }
    if (t === ultimoTexto[n] || bloqueadas.has(n)) continue;
    const d = ler(n);
    if (t !== null && d === null) continue; // ilegível ou versão nova: mantém o que está na memória
    if (n === 'marcas') marcas = new Set(d || []); else meus = (d || []).map(limparMeu);
    mudou = true;
  }
  if (mudou) dadosMudaram();
}
addEventListener('storage', sincronizar);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); else if (relogioPrefs) salvarPrefs(true); });
addEventListener('pagehide', () => { if (relogioPrefs) salvarPrefs(true); });
