// Defeitos achados na revisão. Uso: node testes/regressao.js [pasta com index.html e sw.js]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const dir = path.resolve(process.argv[2] || path.join(__dirname, '../dist'));
let ok = 0, ruim = 0;
const t = (n, c, x = '') => { c ? ok++ : ruim++; console.log(c ? 'PASSOU ' : 'FALHOU ', n, x === '' ? '' : `[${x}]`); };
(async () => {
  let erro = 0;
  const s = http.createServer((q, r) => {
    const n = q.url.split('?')[0].slice(1) || 'index.html';
    if (erro) { r.writeHead(erro); return r.end('pagina de erro'); }
    if (n === 'outra.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<title>Outra</title>outra'); }
    if (!fs.existsSync(path.join(dir, n))) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': n.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); r.end(fs.readFileSync(path.join(dir, n)));
  }).listen(0);
  const u = `http://localhost:${s.address().port}/`, b = await chromium.launch();
  const novo = () => b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const abas = async f => { // duas abas; a primeira falha ao salvar por um tempo
    const x = await novo(), A = await x.newPage(), B = await x.newPage();
    for (const p of [A, B]) { await p.goto(u); await p.waitForTimeout(400); }
    const disco = () => B.evaluate(() => JSON.parse(localStorage['mapa-elden-ring.marcas']).dados);
    const cx = async (p, n) => { await p.bringToFront(); await p.locator('#linhas .item input').nth(n).click(); };
    const quebrar = () => A.evaluate(() => { window.__s = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('cheio'); }; });
    const consertar = () => A.evaluate(() => { Storage.prototype.setItem = window.__s; });
    await f({ A, B, disco, cx, quebrar, consertar }); await x.close();
  };
  await abas(async ({ A, disco, cx, B, quebrar, consertar }) => {
    await quebrar(); await cx(A, 0); await cx(B, 1); await cx(B, 2); await consertar(); await cx(A, 3); await A.waitForTimeout(200);
    t('aba que volta a salvar soma as marcas da outra', (await disco()).length === 4, (await disco()).length);
    t('e a tela dela mostra as quatro', await A.locator('#linhas .item input:checked').count() === 4);
  });
  await abas(async ({ A, disco, cx, B, quebrar, consertar }) => {
    await cx(A, 0); await cx(A, 1); await B.waitForTimeout(200); await quebrar(); await cx(A, 0); await cx(B, 2); await consertar(); await cx(A, 3); await A.waitForTimeout(200);
    t('desmarcar durante a falha continua valendo', (await disco()).length === 3, (await disco()).length);
  });
  const x = await novo(), p = await x.newPage(); await p.goto(u); await p.waitForTimeout(1200);
  const busca = async q => { await p.fill('#busca', q); await p.waitForTimeout(250); return p.locator('#linhas .item .nome').allTextContents(); };
  t('busca sem apóstrofo', (await busca('lords heal')).includes("Regeneração do Lorde") && (await busca('millicents')).length > 0);
  t('busca com apóstrofo reto ou curvo', (await busca("lord's heal")).includes("Regeneração do Lorde") && (await busca('lord’s heal')).includes("Regeneração do Lorde"));
await busca('caelid'); t('busca por região', +(await p.innerText('#resumo')).split(' de ')[1] > 40, await p.innerText('#resumo'));
  await busca(''); await p.click('#b-filtros'); await p.click('#f-perdivel'); await p.waitForTimeout(200);
  const nota = await p.innerText('#nota-lista'); t('aviso de perdível cita quests e lembranças', /quest/i.test(nota) && /lembran/i.test(nota) && !/quase todos ficam em Leyndell/i.test(nota));
  await p.goto(u + 'outra.html'); await p.waitForTimeout(400); erro = 503;
  await p.goto(u); await p.waitForTimeout(500); t('servidor com erro 503 abre a cópia do app', (await p.title()).includes('Elden Ring'), await p.title());
  erro = 0; s.closeAllConnections(); s.close();
  await p.goto(u).catch(() => {}); await p.waitForTimeout(500); t('abrir outra página não troca a cópia offline', (await p.title()).includes('Elden Ring'), await p.title());
  await b.close(); console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
})();
