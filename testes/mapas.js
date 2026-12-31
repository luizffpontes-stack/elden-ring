// Escolher o mapa filtra os objetivos do lugar. Uso: node testes/mapas.js
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const itens = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/itens.json'))), { mapa } = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/mapa.json')));
let ok = 0, ruim = 0; const t = (n, c, x = '') => { c ? ok++ : ruim++; console.log(c ? 'PASSOU ' : 'FALHOU ', n, x === '' ? '' : `[${x}]`); };
(async () => {
  const b = await chromium.launch();
  await Promise.all([['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['computador', { viewport: { width: 1280, height: 800 } }]].map(async ([tela, op]) => {
    const x = await b.newContext(op), p = await x.newPage(); p.on('pageerror', e => t('erro de script', false, e.message));
    const u = 'file://' + path.join(__dirname, '../dist/index.html'); await p.goto(u); await p.waitForTimeout(500);
    const total = async () => +(await p.innerText('#resumo')).split(' de ')[1].split(' em ')[0].replace(/\D/g, ''), porId = Object.fromEntries(itens.map(i => [i.id, i]));
    const escolher = async s => { await p.click('#b-mapa'); await p.click(s); await p.waitForTimeout(420); }, foto = n => p.screenshot({ path: path.join(__dirname, `capturas/mapas-${tela}-${n}.png`) });
    let errado = [], n = 0;
    for (const [c, m] of Object.entries(mapa)) for (const r of m.regioes) {
      await escolher(`[data-regiao="${r.nome}"]`); n++;
      const quer = itens.filter(i => i.regiao === r.nome), g = await p.evaluate(() => __mapa.grupos()), v = await p.evaluate(() => __mapa.vista());
      const pinos = new Set(g.flatMap(q => q.ids)), comPino = quer.filter(i => i.x !== null && i.camada === c && i.id !== 'graca-sorcerers-isle' && i.id !== 'memoria-memory-stone-5');
      if (await total() !== quer.length) errado.push(r.nome + ' total'); if (v.camada !== c) errado.push(r.nome + ' camada');
      if (!comPino.every(i => pinos.has(i.id))) errado.push(r.nome + ' faltou pino');
      if (g.some(q => q.x < 0 || q.y < 0 || q.x > v.L || q.y > v.A)) errado.push(r.nome + ' pino fora da tela');
      if (['Limgrave', 'Caelid', 'Leyndell, Royal Capital', 'Siofra River', 'Shadow Keep', 'Liurnia of the Lakes'].includes(r.nome)) await foto(r.nome.split(' ')[0].replace(',', ''));
    }
    t(`${tela}: cada mapa mostra só os objetivos dele, inteiros na tela`, !errado.length, `${n} mapas ${errado.slice(0, 5)}`);
    await escolher('[data-regiao="Limgrave"]'); await p.click('#g-chefes'); await p.waitForTimeout(100);
    const cl = itens.filter(i => i.regiao === 'Limgrave' && i.categoria === 'chefe').length; t(`${tela}: junta com Chefes`, await total() === cl && (await p.innerText('#conta-mapa')) === `0/${cl}`, cl);
    await p.locator('#linhas label').first().click(); await p.waitForTimeout(500); t(`${tela}: contador do mapa sobe ao marcar`, (await p.innerText('#conta-mapa')) === `1/${cl}`, await p.innerText('#conta-mapa'));
    await p.click('#b-mapa'); await foto('escolha'); await p.keyboard.press('Escape');
    await p.reload(); await p.waitForTimeout(500); t(`${tela}: mapa escolhido continua ao reabrir`, (await p.innerText('#nome-mapa')) === 'Limgrave' && await total() === cl);
    await p.click('#g-tudo'); t(`${tela}: Tudo mantém o mapa`, await total() === itens.filter(i => i.regiao === 'Limgrave').length);
    await escolher('[data-camada=superficie]'); t(`${tela}: superfície inteira tira o filtro`, await total() === itens.length); await foto('inteira');
    await p.click('[data-aba=progresso]'); await p.click('#tela-progresso >> text="Caelid"'); await p.waitForTimeout(500); t(`${tela}: tocar na região em Progresso abre o mapa dela`, (await p.innerText('#nome-mapa')) === 'Caelid' && await total() === itens.filter(i => i.regiao === 'Caelid').length);
    await p.click('[data-aba=lista]'); await escolher('[data-camada=superficie]');
    const busca = async q => { await p.fill('#busca', q); await p.waitForTimeout(350); return p.locator('#linhas .nome').allInnerTexts(); };
    const pt = await busca('Rios de Sangue'), en = await busca('Rivers of Blood'), rg = await busca('Weeping Peninsula Morne');
    t(`${tela}: busca em português e em inglês acham o mesmo item`, pt.some(q => q.includes('Rios de Sangue')) && en.some(q => q.includes('Rios de Sangue')) && rg.length > 0, pt[0]);
    await busca(''); await p.reload(); await p.waitForTimeout(500); if (await p.locator('#painel').getAttribute('data-altura') === 'lista') { await p.click('#alca'); await p.waitForTimeout(500); } await escolher('[data-regiao="Weeping Peninsula"]'); t(`${tela}: mapa com nome em português`, (await p.innerText('#nome-mapa')) === 'Península das Lágrimas'); await foto('peninsula');
    await x.close();
  }));
  await b.close(); console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
})();
