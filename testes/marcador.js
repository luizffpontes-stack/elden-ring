// Tocar no pino crava o marcador na hora; marcar na lista também. Uso: node testes/marcador.js
const { chromium } = require('playwright'), path = require('path');
let ok = 0, ruim = 0; const t = (n, c, x = '') => { c ? ok++ : ruim++; console.log(c ? 'PASSOU ' : 'FALHOU ', n, x === '' ? '' : `[${x}]`); };
(async () => {
  const b = await chromium.launch();
  for (const [tela, op] of [['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['computador', { viewport: { width: 1280, height: 800 } }]]) {
    const x = await b.newContext(op), p = await x.newPage(); p.on('pageerror', e => t('erro de script', false, e.message));
    await p.goto('file://' + path.join(__dirname, '../dist/index.html')); await p.waitForTimeout(500);
    const feitos = () => p.evaluate(() => Object.keys(JSON.parse(localStorage['mapa-elden-ring.marcas'] || '{"dados":[]}').dados.reduce ? Object.fromEntries(JSON.parse(localStorage['mapa-elden-ring.marcas'] || '{"dados":[]}').dados.map(i => [i, 1])) : {}));
    const n = async () => (await p.locator('#linhas input:checked').count());
    const toque = async g => { const c = await p.locator('#mapa').boundingBox(); op.hasTouch ? await p.touchscreen.tap(c.x + g.x, c.y + g.y) : await p.mouse.click(c.x + g.x, c.y + g.y); };
    const g = () => p.evaluate(() => __mapa.grupos()), livre = async f => { const v = await p.evaluate(() => __mapa.vista()); return (await g()).find(q => f(q) && q.x > 40 && q.y > 80 && q.x < v.L - 80 && q.y < v.A - 40); };
    const foto = n => p.screenshot({ path: path.join(__dirname, `capturas/marcador-${tela}-${n}.png`) });
    await p.click('#g-chefes'); await p.evaluate(() => __mapa.centrar(3900, 6950, .3)); await p.waitForTimeout(300); await foto(1);
    const a = await livre(q => !q.varios && q.pend === 1 && q.total === 1); t(`${tela}: há pino de um chefe só`, !!a);
    await toque(a); await p.waitForTimeout(150); await foto(2); await p.waitForTimeout(700);
    const d = (await g()).find(q => q.solo); t(`${tela}: tocar no chefe crava o marcador na hora`, d && d.estado === 'concluido', d && d.estado); await foto(3);
    t(`${tela}: checklist acompanha`, await n() === 1);
    await p.click('#torrada button'); await p.waitForTimeout(200); t(`${tela}: desfazer tira o marcador`, (await g()).find(q => q.solo).estado === 'pendente');
    await toque((await g()).find(q => q.solo)); await p.waitForTimeout(700); t(`${tela}: tocar de novo crava outra vez`, (await g()).find(q => q.solo).estado === 'concluido');
    await toque((await g()).find(q => q.solo)); await p.waitForTimeout(300); t(`${tela}: tocar num marcado não apaga a marca`, (await g()).find(q => q.solo).estado === 'concluido');
    await p.click('#b-voltar'); await p.waitForTimeout(700); await p.reload(); await p.waitForTimeout(500); t(`${tela}: marcador continua ao reabrir`, (await g()).some(q => q.total > q.pend));
    await p.click('#g-tudo'); await p.evaluate(() => __mapa.centrar(3900, 6950, .5)); await p.waitForTimeout(300);
    const m = await livre(q => !q.varios && q.pend > 2); await toque(m); await p.waitForTimeout(400); const s = (await g()).find(q => q.solo);
    t(`${tela}: lugar com vários itens não marca nada sozinho`, s.pend === m.pend && s.total === m.total);
    await p.locator('#linhas label').first().click(); await p.waitForTimeout(700); t(`${tela}: tocar num item da lista do lugar marca só ele`, (await g()).find(q => q.solo).pend === m.pend - 1); await foto(4);
    await p.click('#b-voltar'); await p.click('#g-chefes'); await p.waitForTimeout(200); await p.locator('#linhas .item:not(.feito) label').nth(1).click(); await p.waitForTimeout(1300);
    const z = (await g()).find(q => q.solo), v = await p.evaluate(() => __mapa.vista()); t(`${tela}: marcar na lista leva o mapa ao marcador`, z && z.pend < z.total && z.x > 0 && z.x < v.L && z.y > 0 && z.y < v.A, z && `${Math.round(z.x)},${Math.round(z.y)}`); await foto(5);
    await x.close();
  }
  await b.close(); console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
})();
