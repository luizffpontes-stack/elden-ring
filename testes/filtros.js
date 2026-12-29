// Filtro por categoria com os dados reais. Uso: node testes/filtros.js
const { chromium } = require('playwright'), path = require('path'), fs = require('fs');
const itens = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/itens.json'))), { grupos } = JSON.parse(fs.readFileSync(path.join(__dirname, '../dados/mapa.json')));
let ok = 0, ruim = 0; const t = (n, c, x = '') => { c ? ok++ : ruim++; console.log(c ? 'PASSOU ' : 'FALHOU ', n, x === '' ? '' : `[${x}]`); };
(async () => {
  const b = await chromium.launch();
  for (const [tela, op] of [['celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['computador', { viewport: { width: 1280, height: 800 } }]]) {
    const x = await b.newContext(op), p = await x.newPage(); p.on('pageerror', e => t('erro de script', false, e.message));
    const u = 'file://' + path.join(__dirname, '../dist/index.html');
    await p.goto(u); await p.waitForTimeout(500);
    const total = async () => +(await p.innerText('#resumo')).split(' de ')[1].replace(/\D/g, '');
    const noMapa = () => p.evaluate(() => { const c = Object.fromEntries(__mapa.itens().map(i => [i.id, i.categoria])); return [...new Set(__mapa.grupos().flatMap(g => g.ids).map(i => c[i]))]; });
    for (const g of grupos) {
      await p.click('#g-' + g.id); await p.waitForTimeout(60); const quer = itens.filter(i => g.cats.includes(i.categoria)).length, li = await p.locator('#linhas .item').first().getAttribute('data-id');
      t(`${tela}: ${g.nome} mostra só isso`, await total() === quer && g.cats.includes(itens.find(i => i.id === li).categoria), quer);
      await p.click('#g-' + g.id);
    }
    t(`${tela}: desligar o último volta a mostrar tudo`, await total() === itens.length && await p.getAttribute('#g-tudo', 'aria-pressed') === 'true');
    const n = c => itens.filter(i => c.includes(i.categoria)).length, armas = grupos.find(g => g.id === 'armas').cats;
    await p.click('#g-chefes'); await p.click('#g-armas'); t(`${tela}: chefes e armas juntos`, await total() === n(['chefe', ...armas]), await total());
    { // ícone e precisão de cada pino, conferidos contra a base
      const porId = Object.fromEntries(itens.map(i => [i.id, i])), gr = Object.fromEntries(grupos.flatMap(g => g.cats.map(c => [c, g.id])));
      const icones = await p.evaluate(() => __mapa.icones()); t(`${tela}: toda categoria tem ícone próprio`, grupos.flatMap(g => g.cats).every(c => icones.includes(c)), icones.length);
      let visto = 0, errado = [];
      for (const [cx, cy] of [[1970, 4600], [3900, 6900], [4400, 3500]]) {
        await p.evaluate(([x, y]) => __mapa.centrar(x, y, .9), [cx, cy]);
        for (const g of (await p.evaluate(() => __mapa.grupos())).filter(g => !g.varios)) {
          const l = g.ids.map(i => porId[i]).filter(i => ['chefe', ...armas].includes(i.categoria)); if (!l.length) continue; visto++;
          const cats = new Set(l.map(i => i.categoria)), gs = new Set(l.map(i => gr[i.categoria])), certo = l.every(i => i.precisao === 'exato') ? 'exato' : l.every(i => i.precisao === 'aproximado') ? 'aproximado' : 'perto';
          if (g.forma !== certo || (cats.size === 1 && g.icone !== l[0].categoria) || (gs.size > 1 && g.icone !== 'misto')) errado.push(l[0].nome);
        }
      }
      t(`${tela}: pino mostra ícone e precisão do que está filtrado`, visto > 20 && !errado.length, `${visto} pinos ${errado.slice(0, 3)}`);
    }
    await p.click('#g-tudo'); await p.click('#b-filtros'); t(`${tela}: painel mostra as categorias sem rolar`, await p.locator('#cat-katana').isVisible() && (await p.locator('#cat-chefe').boundingBox()).y < 700);
    await p.waitForTimeout(300); t(`${tela}: nada sai da tela com o painel aberto`, await p.evaluate(() => document.getElementById('abas').getBoundingClientRect().bottom <= innerHeight && document.getElementById('app').scrollHeight <= document.getElementById('app').clientHeight));
    await p.click('#cat-katana'); await p.click('#cat-tali'); t(`${tela}: botão diz quantos vai mostrar`, (await p.innerText('#b-ver')).includes(String(n(['katana', 'tali']))), await p.innerText('#b-ver'));
    t(`${tela}: grupo com parte ligada aparece como parcial`, await p.getAttribute('#g-armas', 'aria-pressed') === 'mixed');
    if (tela === 'celular') await p.screenshot({ path: path.join(__dirname, 'capturas/filtro-painel.png') });
    await p.click('#b-ver'); await p.waitForTimeout(350); t(`${tela}: ver itens devolve o mapa`, (await p.locator('#area-mapa').boundingBox()).height > 200 && await p.isVisible('#linhas'));
    // o pino pode juntar itens; o que ele conta e lista primeiro obedece ao filtro
    const soma = await p.evaluate(() => __mapa.grupos().reduce((s, g) => s + g.total, 0)), quer = itens.filter(i => ['katana', 'tali'].includes(i.categoria) && i.x !== null && i.camada === 'superficie').length;
    t(`${tela}: pinos contam só o que foi filtrado`, soma === quer, `${soma} de ${quer}`);
    await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(500); t(`${tela}: escolha continua ao reabrir`, await total() === n(['katana', 'tali']));
    await p.evaluate(() => { const k = 'mapa-elden-ring.prefs', o = JSON.parse(localStorage[k]); delete o.dados.filtros.categorias; o.dados.filtros.categoria = 'chefe'; localStorage[k] = JSON.stringify(o); }); await p.goto('about:blank'); await p.goto(u); await p.waitForTimeout(500);
    t(`${tela}: filtro salvo na versão antiga é aproveitado`, await total() === n(['chefe']), await total());
    await p.click('#g-tudo'); await p.fill('#busca', 'katana'); await p.waitForTimeout(250); t(`${tela}: buscar o tipo acha as armas`, await total() >= n(['katana']), await total());
    await p.fill('#busca', ''); await p.waitForTimeout(250); if (tela === 'celular') await p.press('#busca', 'Enter');
    await p.click('[data-aba=progresso]'); t(`${tela}: progresso tem linha de Armas`, (await p.innerText('#tela-progresso')).includes('Katanas')); await p.screenshot({ path: path.join(__dirname, `capturas/filtro-progresso-${tela}.png`) });
    await p.click('#tela-progresso >> text=Katanas'); await p.waitForTimeout(150); t(`${tela}: tocar em Katanas abre só elas`, await total() === n(['katana']));
    if (tela === 'celular') { await p.click('#g-tudo'); await p.click('#g-chefes'); await p.locator('#linhas button', { hasText: 'Ver no mapa' }).nth(3).click(); await p.waitForTimeout(1800); await p.screenshot({ path: path.join(__dirname, 'capturas/filtro-perto.png') }); }
    else await p.screenshot({ path: path.join(__dirname, 'capturas/filtro-pc.png') });
    await x.close();
  }
  await b.close(); console.log(`\n${ok} passaram, ${ruim} falharam`); process.exit(ruim ? 1 : 0);
})();
