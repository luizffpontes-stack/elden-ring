// Dentro do Claude, o progresso fica guardado na conta da pessoa (documento privado). Fora dele, nada aqui roda.
// "naConta" é o que a conta tinha por último; a diferença para a memória é o que falta enviar.
const naConta = { marcas: new Set(), meus: new Map() };
const nuvem = { doc: null, uid: null, pronta: false, existe: false, enviando: false, falhas: 0, relogio: 0, downloads: null, estado: 'Conectando à sua conta…' };
const textoMeu = i => JSON.stringify(limparMeu(i));

function faltaEnviar() {
  const c = { marcas: {}, meus: {} }, ids = new Set(meus.map(i => i.id));
  for (const i of marcas) if (!naConta.marcas.has(i)) c.marcas[i] = 1;
  for (const i of naConta.marcas) if (!marcas.has(i)) c.marcas[i] = 0;
  for (const i of meus) if (naConta.meus.get(i.id) !== textoMeu(i)) c.meus[i.id] = limparMeu(i);
  for (const id of naConta.meus.keys()) if (!ids.has(id)) c.meus[id] = 0;
  c.total = Object.keys(c.marcas).length + Object.keys(c.meus).length;
  return c;
}
function aplicarEm(alvo, c) {
  for (const [i, v] of Object.entries(c.marcas || {})) if (v) alvo.marcas.add(i); else alvo.marcas.delete(i);
  for (const [i, v] of Object.entries(c.meus || {})) if (meuValido(v)) alvo.meus.set(i, textoMeu(v)); else alvo.meus.delete(i);
}
function lembrarConta() {
  // só vale junto com as marcas gravadas aqui; sem elas, a diferença pareceria uma desmarcação
  try {
    if (falhouSalvar || bloqueadas.size) localStorage.removeItem(PREFIXO + 'conta');
    else localStorage.setItem(PREFIXO + 'conta', JSON.stringify({ uid: nuvem.uid, marcas: [...naConta.marcas], meus: [...naConta.meus] }));
  } catch (e) { /* sem essa lembrança, a próxima abertura só soma */ }
}
function estadoNuvem(texto, aviso) {
  nuvem.estado = texto; avisar('nuvem', aviso || '');
  if ($('estado-nuvem')) $('estado-nuvem').textContent = texto;
}
function chegouDaConta(s) {
  if (s.metadata.fromCache || s.metadata.hasPendingWrites) return;
  const daqui = faltaEnviar(), junto = { marcas: new Set(), meus: new Map() };
  nuvem.pronta = true; nuvem.existe = s.exists;
  if (!s.exists) { naConta.marcas = new Set(); naConta.meus = new Map(); return enviarNuvem(); } // conta vazia nunca apaga o que está aqui
  aplicarEm(junto, s.data());
  naConta.marcas = new Set(junto.marcas); naConta.meus = new Map(junto.meus);
  aplicarEm(junto, daqui);
  const mudouMarcas = junto.marcas.size !== marcas.size || [...junto.marcas].some(i => !marcas.has(i));
  const mudouMeus = junto.meus.size !== meus.length || meus.some(i => junto.meus.get(i.id) !== textoMeu(i));
  if (mudouMarcas) { marcas = junto.marcas; salvarMarcas(); }
  if (mudouMeus) { meus = [...junto.meus.values()].map(t => JSON.parse(t)); salvarMeus(); }
  if (mudouMarcas || mudouMeus) dadosMudaram();
  lembrarConta(); enviarNuvem();
}
function agendarNuvem(ms = 150) { if (nuvem.doc) { clearTimeout(nuvem.relogio); nuvem.relogio = setTimeout(enviarNuvem, ms); } }
async function enviarNuvem() {
  if (!nuvem.pronta || nuvem.enviando) return;
  const { total, ...c } = faltaEnviar();
  if (!total) { nuvem.falhas = 0; estadoNuvem('Progresso salvo na sua conta.'); return; }
  nuvem.enviando = true; estadoNuvem('Salvando na sua conta…', nuvem.falhas ? avisos.nuvem : '');
  try {
    if (nuvem.existe) await nuvem.doc.update(c); else await nuvem.doc.set({ versao: VERSAO, ...c });
    nuvem.existe = true; nuvem.falhas = 0; aplicarEm(naConta, c); lembrarConta();
    nuvem.enviando = false; enviarNuvem();
  } catch (e) {
    nuvem.enviando = false; nuvem.falhas++;
    estadoNuvem('Ainda não salvo na sua conta.', 'As últimas marcações ainda não foram salvas na sua conta. Mantenha a página aberta: estou tentando de novo.');
    agendarNuvem(Math.min(60000, 2000 * 2 ** nuvem.falhas));
  }
}
async function ligarNuvem() {
  const demora = setTimeout(() => estadoNuvem('Sem resposta da sua conta.', 'Ainda não carreguei o progresso da sua conta. O que você marcar agora só será salvo quando ela responder: mantenha a página aberta.'), 10000);
  const semConta = () => { clearTimeout(demora); nuvem.doc = null; estadoNuvem('Sem acesso à sua conta.', 'Não consegui acessar sua conta: o que você marcar agora pode se perder. Recarregue a página ou exporte um backup em Ajustes.'); };
  claude.use('downloads').then(d => { nuvem.downloads = d; }, () => {});
  try {
    const [db, pessoa] = await Promise.all([claude.use('db'), claude.use('user')]);
    nuvem.uid = pessoa && await pessoa.id();
    if (!db || !nuvem.uid) return semConta();
    try { // o que a conta tinha na última visita; só serve se as marcas deste navegador também estão aqui
      const o = JSON.parse(localStorage.getItem(PREFIXO + 'conta'));
      if (o && o.uid === nuvem.uid && ultimoTexto.marcas && ultimoTexto.meus !== undefined && !Object.keys(avisos).includes('leitura')) {
        naConta.marcas = new Set(o.marcas);
        if (ultimoTexto.meus) naConta.meus = new Map(o.meus);
      }
    } catch (e) { /* segue só somando */ }
    nuvem.doc = db.doc(`data/users/${nuvem.uid}/progresso`);
    nuvem.doc.onSnapshot(s => { if (!s.metadata.fromCache) clearTimeout(demora); chegouDaConta(s); }, semConta);
  } catch (e) { semConta(); }
}
async function baixarNaNuvem(nome, texto) {
  try {
    if (!nuvem.downloads) throw { code: 'unavailable' };
    await nuvem.downloads.save({ filename: nome, data: texto });
    torrada('Backup salvo.');
  } catch (e) {
    if (e && e.code === 'declined') return;
    const area = el('textarea', { readonly: true, rows: 5, 'aria-label': 'Conteúdo do backup', style: 'width:100%' }); area.value = texto;
    dialogo('Copie o backup', [el('p', {}, 'Este aplicativo não deixou baixar o arquivo. Copie o texto e guarde em uma nota.'), area], [
      { texto: 'Copiar', classe: 'forte', acao: () => navigator.clipboard.writeText(texto).then(() => torrada('Backup copiado.'), () => torrada('Não consegui copiar. Abra de novo e selecione o texto.')) }, { texto: 'Fechar' }]);
  }
}
if (NUVEM) {
  ligarNuvem();
  document.addEventListener('visibilitychange', () => { if (document.hidden) enviarNuvem(); });
}
