// Sincronização com a conta, contra um banco falso guardado no Node. Uso: node testes/nuvem.js
const { chromium } = require('playwright'), path = require('path');
const u = 'file://' + path.join(__dirname, '../dist/index.html');
let ok = 0, ruim = 0; const t = (n, c, x = '') => { c ? ok++ : ruim++; console.log(c ? 'PASSOU ' : 'FALHOU ', n, x === '' ? '' : `[${x}]`); };
(async () => {
  const b = await chromium.launch(); let doc = null, fora = false, paginas = [];
  const junta = (a, c) => { for (const [k, v] of Object.entries(c)) a[k] = v && typeof v === 'object' && a[k] && typeof a[k] === 'object' ? junta(a[k], v) : v; return a; };
  const n = () => Object.values(doc?.marcas || {}).filter(Boolean).length;
  const abrir = async ({ ctx, semDisco } = {}) => {
    const x = ctx || await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await x.newPage();
    p.on('pageerror', e => t('sem erro de script', false, e.message));
    await p.exposeFunction('__ler', () => fora ? 'fora' : doc);
    await p.exposeFunction('__escrever', async (modo, d) => { if (fora) return 'unavailable'; if (modo === 'update' && !doc) return 'invalid_argument'; doc = modo === 'set' ? d : junta(doc, d); for (const q of paginas) if (!q.isClosed()) q.evaluate(() => window.__avisa && window.__avisa()).catch(() => {}); return ''; });
    await p.addInitScript(semDisco => {
      if (semDisco) Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } });
      const escrever = async (m, d) => { const e = await window.__escrever(m, JSON.parse(JSON.stringify(d))); if (e) throw { code: e }; };
      const ref = { set: d => escrever('set', d), update: d => escrever('update', d), onSnapshot(f) { window.__avisa = async () => { const d = await window.__ler(); if (d === 'fora') return setTimeout(window.__avisa, 300); f({ exists: !!d, data: () => d || undefined, metadata: { fromCache: false, hasPendingWrites: false } }); }; window.__avisa(); } };
      const caps = { db: { doc: c => { if (c !== 'data/users/u_1/progresso') throw new TypeError(c); return ref; } }, user: { id: async () => 'u_1' }, downloads: { save: async () => { throw { code: 'host_unavailable' }; } } };
      window.claude = { use: async k => { await new Promise(r => setTimeout(r, 200)); return caps[k] || null; } };
    }, semDisco);
    paginas.push(p); await p.goto(u); await p.waitForTimeout(700); return p;
  };
  const cx = async (p, i) => { await p.bringToFront(); await p.locator('#linhas .item input').nth(i).click(); await p.waitForTimeout(450); };
  const feitos = p => p.locator('#linhas .item input:checked').count();
  let p = await abrir({ semDisco: true }); await cx(p, 0); await cx(p, 1);
  t('navegador sem armazenamento: salva na conta', n() === 2, n()); t('e não mostra aviso falso', await p.locator('#aviso-salvar').isHidden()); await p.close();
  p = await abrir({ semDisco: true }); t('reabrir traz as marcas', await feitos(p) === 2);
  const q = await abrir(); t('outro aparelho vê as mesmas', await feitos(q) === 2);
  await cx(q, 2); t('marca de um aparece no outro ao vivo', await feitos(p) === 3); await cx(p, 0); t('desmarcar também', await feitos(q) === 2 && n() === 2);
  fora = true; await cx(q, 4); await q.waitForTimeout(300); t('conta fora do ar: avisa', await q.locator('#aviso-salvar').isVisible());
  fora = false; await q.waitForTimeout(4600); t('volta: envia sozinho e tira o aviso', n() === 3 && await q.locator('#aviso-salvar').isHidden(), n());
  const ctx = q.context(); fora = true; await cx(q, 5); await q.close(); doc.marcas = junta(doc.marcas, { 'de-outro-aparelho': 1 }); fora = false;
  const r = await abrir({ ctx }); t('marca feita sem conexão e fechada não se perde', n() === 5, n());
  await cx(r, 5); await r.close(); fora = true; const s0 = await abrir({ ctx }); await s0.locator('#linhas .item input:checked').first().click(); await s0.close(); fora = false;
  const s = await abrir({ ctx }); await s.waitForTimeout(300); t('desmarca feita sem conexão também vale', n() === 3, n());
  doc = null; const antes = await feitos(s); await s.close(); const v = await abrir({ ctx }); t('conta vazia não apaga as marcas locais', await feitos(v) === antes && n() > 0, n());
  await v.evaluate(() => localStorage.removeItem('mapa-elden-ring.marcas')); await v.close(); const w = await abrir({ ctx }); t('perder os dados do navegador não apaga a conta', n() === 3 && await feitos(w) === antes, n());
  await w.click('[data-aba=meus]'); await w.click('#b-novo'); await w.fill('#m-nome', '<b>Teste</b>'); await w.click('#b-escolher'); await w.click('#b-usar-ponto'); await w.click('button[type=submit]'); await w.waitForTimeout(500);
  const z = await abrir(); await z.click('[data-aba=meus]'); t('item próprio chega ao outro aparelho', (await z.innerText('#tela-meus')).includes('<b>Teste</b>'));
  await z.click('[aria-label^="Excluir"]'); await z.waitForTimeout(500); t('excluir item próprio também', !(await w.innerText('#tela-meus')).includes('<b>Teste</b>'));
  await z.click('[data-aba=ajustes]'); t('Ajustes diz que está salvo', (await z.innerText('#estado-nuvem')).includes('salvo')); await z.click('#b-exportar'); await z.waitForTimeout(200); t('sem download, oferece copiar', (await z.innerText('#dialogo')).includes('Copie o backup'));
  await z.screenshot({ path: path.join(__dirname, 'capturas/nuvem.png') });
  await b.close(); console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
})();
