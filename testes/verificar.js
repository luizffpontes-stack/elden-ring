// Verificações em navegador real. Uso: node testes/verificar.js [celular|computador|tudo] [caminho do index.html]
// Sem caminho usa testes/dist (dados de teste). Precisa do Playwright.
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const arq = path.resolve(process.argv[3] || path.join(__dirname, 'dist/index.html')), dir = path.dirname(arq);
const caps = path.join(__dirname, 'capturas'); fs.mkdirSync(caps, { recursive: true });
let ok = 0, ruim = 0;
const t = (nome, cond, extra = '') => { cond ? ok++ : ruim++; console.log(`${cond ? 'PASSOU' : 'FALHOU'}  ${nome}${extra !== '' ? '  [' + extra + ']' : ''}`); };
let srv, porta; const arquivos = [];
const servir = () => new Promise(r => { srv = http.createServer((q, s) => { const f = q.url.startsWith('/sw.js') ? 'sw.js' : 'index.html'; s.setHeader('content-type', f === 'sw.js' ? 'text/javascript' : 'text/html; charset=utf-8'); s.end(fs.readFileSync(path.join(dir, f))); }).listen(porta || 0, '127.0.0.1', () => { porta = srv.address().port; r(); }); });

(async () => {
  await servir();
  const URL_ = `http://127.0.0.1:${porta}/`;
  const b = await chromium.launch();
  for (const [tela, w, h, movel] of [['celular', 390, 844, true], ['computador', 1280, 800, false]].filter(x => !process.argv[2] || ['tudo', x[0]].includes(process.argv[2]))) {
    console.log(`\n== ${tela} ${w}x${h} ==`);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: movel, hasTouch: movel, colorScheme: movel ? 'dark' : 'light', acceptDownloads: true });
    ctx.setDefaultTimeout(5000);
    const p = await ctx.newPage(), erros = [];
    const vigiar = q => { q.on('console', m => { if (['error', 'warning'].includes(m.type())) erros.push(m.text()); }); q.on('pageerror', e => erros.push(e.message)); };
    vigiar(p);
    await p.goto(URL_);
    const G = () => p.evaluate(() => __mapa.grupos()), V = () => p.evaluate(() => __mapa.vista());
    const parar = async () => { await p.waitForFunction(() => __mapa.vista().parada); await p.waitForTimeout(80); };
    const loja = () => p.evaluate(() => { const o = {}; for (const k of Object.keys(localStorage).sort()) o[k] = localStorage[k]; return JSON.stringify(o); });
    const buscar = async s => { await p.fill('#busca', s); await p.waitForTimeout(220); };
    const abrirFiltros = async () => { if (await p.isHidden('#filtros')) await p.click('#b-filtros'); };
    const item = id => p.locator(`#linhas [data-id="${id}"]`);
    const tocar = async (x, y) => { const c = await p.locator('#mapa').boundingBox(); movel ? await p.touchscreen.tap(c.x + x, c.y + y) : await p.mouse.click(c.x + x, c.y + y); };
    const idDe = nome => p.evaluate(n => __mapa.itens().find(i => i.nomeEn === n)?.id, nome);
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${caps}/${tela}-1-inicio.png` });

    const it = await p.evaluate(() => __mapa.itens());
    t('mais de mil itens e id únicos', it.length > 1000 && new Set(it.map(i => i.id)).size === it.length, it.length);
    const nPerd = it.filter(i => i.perdivel).length;
    await abrirFiltros();
    const opChefe = 'chefe';
    await p.click('#cat-chefe'); await p.click('#b-ver');
    t('207 chefes', (await p.textContent('#resumo')).includes('de 207'), await p.textContent('#resumo'));
    await p.click('#b-limpar');

    const nulos = new Set(it.filter(i => i.x === null).map(i => i.id)); let noMapa = 0, desenhados = new Set();
    for (const c of ['superficie', 'subterraneo', 'dlc']) { await p.click('#b-mapa'); await p.click(`[data-camada=${c}]`); for (const g of await G()) for (const i of g.ids) { desenhados.add(i); if (nulos.has(i)) noMapa++; } if (c !== 'superficie') { await p.waitForTimeout(100); await p.screenshot({ path: `${caps}/${tela}-camada-${c}.png` }); } }
    const semPino = it.filter(i => i.x !== null && !i.temPino);
    t('nenhum item sem coordenada no mapa', noMapa === 0 && nulos.size > 0, `${nulos.size} sem ponto`);
    t('todos os outros têm pino', desenhados.size === it.length - nulos.size - semPino.length, `${desenhados.size} com pino, ${semPino.length} com coordenada inválida`);
    await p.click('#b-mapa'); await p.click('[data-camada=superficie]');

    // Ver no mapa partindo de outra camada
    const mohg = await idDe('Mohg, Lord of Blood');
    await buscar('mohg lord');
    if (movel) await p.evaluate(() => document.activeElement.blur());
    await item(mohg).getByRole('button', { name: /Ver no mapa/ }).click();
    await parar();
    let v = await V(), g = (await G()).find(x => x.solo);
    t('"Ver no mapa" troca de camada, centraliza e destaca Mohg', v.camada === 'subterraneo' && g?.ids.includes(mohg) && Math.hypot(g.x - v.L / 2, g.y - v.A / 2) < 25 && v.A > 200, `${v.camada}, mapa ${v.A}px`);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${caps}/${tela}-2-ver-no-mapa.png` });

    // marcar pela lista -> pino
    const antes = g.pend;
    await item(mohg).locator('input').click();
    g = (await G()).find(x => x.solo);
    t('marcar pela lista muda o pino', g.pend === antes - 1 && g.estado !== 'pendente', `${antes} -> ${g.pend}, ${g.estado}`);
    await p.click('#torrada button');
    t('desfazer devolve o pino e a caixa', (await G()).find(x => x.solo).pend === antes && !(await item(mohg).locator('input').isChecked()));
    // marcar pelo pino -> lista
    await tocar(g.x, g.y); await p.waitForTimeout(150);
    t('tocar no pino abre a lista do ponto', await p.isVisible('#topo-ponto'), await p.textContent('#titulo-ponto'));
    await p.screenshot({ path: `${caps}/${tela}-3-ponto.png` });
    // com um item só no filtro o toque no pino já marca; com vários, marca-se na lista do lugar
    if (!(await item(mohg).locator('input').isChecked())) await item(mohg).locator('input').click();
    await p.click('#b-voltar');
    t('marcar pelo pino muda a lista', await item(mohg).locator('input').isChecked());
    // alvo de toque: 20 px fora do centro ainda acerta
    g = (await G()).find(x => !x.varios && x.ids.includes(mohg)) || (await G()).find(x => x.ids.includes(mohg));
    if (!g.varios) { await tocar(g.x + 20, g.y); await p.waitForTimeout(150); t('alvo de toque de 44 px', await p.isVisible('#topo-ponto')); await p.click('#b-voltar'); }

    // perdíveis
    await p.click('#b-limpar'); await abrirFiltros(); await p.click('#f-perdivel'); await p.click('#b-ver');
    const verTudo = async () => { // a lista carrega em lotes conforme rola
      for (let n = -1, m; (m = await p.locator('#linhas .item').count()) !== n;) { n = m; if (n) await p.locator('#linhas .item').last().scrollIntoViewIfNeeded(); await p.evaluate(() => { const s = document.getElementById('sentinela'); s && s.scrollIntoView(); }); await p.waitForTimeout(150); }
      return p.locator('#linhas .item').count();
    };
    await verTudo();
    const nomes = await p.locator('#linhas .item .nome').allTextContents();
    t('filtro "perdível" traz todos, com Bolt of Gransax', nomes.length === nPerd && nomes.includes(await p.evaluate(() => __mapa.itens().find(i => i.nomeEn === 'Bolt of Gransax').nome)), nomes.length);
    await p.screenshot({ path: `${caps}/${tela}-4-filtros.png` });
    await p.click('#f-faltando'); await p.locator('#linhas .item input').first().click();
    t('"só faltando" tira o item marcado', (await verTudo()) === nPerd - 1);
    await p.click('#f-faltando'); await p.click('#b-limpar');

    // link Como pegar
    const comPar = it.find(i => i.categoria === opChefe && i.nome.includes('(')), limpo = comPar.nomeEn.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    await buscar(comPar.nome);
    const href = await item(comPar.id).locator('a').getAttribute('href');
    if (movel) { await p.press('#busca', 'Enter'); await p.waitForTimeout(350); t('confirmar a busca devolve o mapa', (await V()).A > 200); }
    t('"Como pegar" sem parênteses e codificado', href === 'https://www.google.com/search?q=' + encodeURIComponent(`Elden Ring ${limpo} location fextralife`), href);
    await buscar('');

    // Meus itens, com nome hostil
    await p.click('[data-aba=meus]'); await p.click('#b-novo');
    const mau = '<img src=x onerror=alert(1)> Uchigatana';
    await p.fill('#m-nome', mau); await p.click('#b-escolher'); await p.waitForTimeout(100);
    await p.screenshot({ path: `${caps}/${tela}-5-escolher-ponto.png` });
    v = await V(); await tocar(v.L * .45, v.A * .5); await parar();
    await p.click('#b-usar-ponto'); await p.click('text=Salvar item');
    t('item próprio salvo como texto', (await p.locator('#tela-meus .nome').first().textContent()) === mau && (await p.locator('#tela-meus img').count()) === 0);
    const meu = await p.evaluate(() => __mapa.itens().find(i => i.id.startsWith('meu-')));
    t('item próprio ganha pino', meu.temPino);
    await p.click('text=Excluir'); const some = (await p.locator('#tela-meus .item').count()) === 0; await p.click('#torrada button');
    t('excluir item próprio e desfazer', some && (await p.locator('#tela-meus .item').count()) === 1);
    await p.locator('#tela-meus').getByRole('button', { name: /Editar/ }).click(); await p.fill('#m-nome', 'Uchigatana'); await p.click('text=Salvar item');
    t('editar mantém o id', (await p.evaluate(id => __mapa.itens().find(i => i.id === id)?.nome, meu.id)) === 'Uchigatana');
    await p.locator('#tela-meus input[type=checkbox]').click();
    await p.click('[data-aba=progresso]');
    await p.screenshot({ path: `${caps}/${tela}-6-progresso.png` });

    // recarregar
    const marcas = await p.evaluate(() => Object.entries(localStorage).find(([k]) => k.endsWith('.marcas'))[1]);
    await p.waitForTimeout(500); let l1 = await loja();
    await p.reload(); await p.waitForTimeout(400);
    t('marcações continuam depois de recarregar', (await loja()) === l1 && JSON.parse(marcas).dados.length === 3, (await loja()) === l1 ? '' : `\n${l1}\n${await loja()}`);
    await buscar('mohg lord'); t('e aparecem marcadas na lista', await item(mohg).locator('input').isChecked()); await buscar('');

    // exportar, limpar, importar
    await p.waitForTimeout(500); l1 = await loja();
    await p.click('[data-aba=ajustes]');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#b-exportar')]);
    const bk = path.join(caps, `backup-${tela}.json`); await dl.saveAs(bk); arquivos.push(bk);
    await p.click('#b-apagar'); await p.locator('dialog').getByRole('button', { name: 'Apagar tudo' }).click();
    const vazio = await p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('.marcas'))[1]).dados.length);
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(700);
    await p.click('[data-aba=ajustes]'); await p.setInputFiles('#arquivo', bk);
    await p.waitForSelector('dialog[open]'); await p.waitForTimeout(100);
    await p.screenshot({ path: `${caps}/${tela}-7-importar.png` });
    await p.locator('dialog').getByRole('button', { name: 'Substituir' }).click(); await p.waitForTimeout(600);
    const l2 = await loja();
    t('exportar, limpar e importar devolve o mesmo estado', vazio === 0 && l2 === l1, l2 === l1 ? '' : `\n${l1}\n${l2}`);
    await p.setInputFiles('#arquivo', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"mapa-elden-ring","formato":1,"marcas":[1],"meus":[]}') });
    await p.waitForSelector('dialog[open]');
    t('backup danificado é recusado sem mexer em nada', (await p.textContent('dialog h2')) === 'Não importei nada' && (await loja()) === l2);
    await p.locator('dialog button').click();
    await p.setInputFiles('#arquivo', bk); await p.waitForSelector('dialog[open]'); await p.locator('dialog').getByRole('button', { name: 'Mesclar' }).click(); await p.waitForTimeout(500);
    t('mesclar o mesmo backup não muda nada', (await loja()) === l2);

    // outra aba
    const p2 = await ctx.newPage(); vigiar(p2); await p2.goto(URL_); await p2.waitForTimeout(400);
    await p2.locator('#linhas .item input').nth(1).click(); await p.waitForTimeout(300);
    const id2 = await p2.locator('#linhas .item').nth(1).getAttribute('data-id');
    await p.bringToFront(); await p.click('[data-aba=lista]'); await p.waitForTimeout(100);
    t('marca feita em outra aba chega aqui', await item(id2).locator('input').isChecked());
    await p2.close();

    // armazenamento falhando e corrompido
    await p.evaluate(() => { Storage.prototype._s = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('cheio', 'QuotaExceededError'); }; });
    await p.locator('#linhas .item input').nth(3).click();
    t('falha ao salvar mostra aviso', await p.isVisible('#aviso-salvar'), await p.textContent('#aviso-salvar'));
    await p.evaluate(() => { Storage.prototype.setItem = Storage.prototype._s; });
    await p.locator('#linhas .item input').nth(4).click();
    t('aviso some quando volta a salvar, sem perder a marca do meio', !(await p.isVisible('#aviso-salvar')) && (await p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.endsWith('.marcas'))[1]).dados.length)) === 6);
    const chaveM = await p.evaluate(() => Object.keys(localStorage).find(k => k.endsWith('.marcas')));
    const bom = await p.evaluate(k => localStorage[k], chaveM);
    await p.evaluate(k => localStorage.setItem(k, '{quebrado'), chaveM); await p.reload(); await p.waitForTimeout(300);
    t('dado ilegível: avisa e guarda cópia', (await p.isVisible('#aviso-salvar')) && (await p.evaluate(() => Object.entries(localStorage).some(([k, v]) => k.includes('ilegivel') && v === '{quebrado'))));
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [chaveM, JSON.stringify({ versao: 99, dados: ['x'] })]); await p.reload(); await p.waitForTimeout(300);
    await p.locator('#linhas .item input').first().click();
    t('formato mais novo não é sobrescrito', (await p.evaluate(k => localStorage[k], chaveM)).includes('99') && await p.isVisible('#aviso-salvar'));
    await p.evaluate(([k, v]) => { for (const c of Object.keys(localStorage)) if (c.includes('ilegivel')) localStorage.removeItem(c); localStorage.setItem(k, v); }, [chaveM, bom]);
    await p.reload(); await p.waitForTimeout(400);

    // gestos
    if (movel) {
      const cdp = await ctx.newCDPSession(p), c = await p.locator('#mapa').boundingBox();
      const toque = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x: c.x + x, y: c.y + y, id })) });
      if ((await V()).A < 100) { await p.click('#alca'); await p.waitForTimeout(350); }
      await p.click('#b-tudo'); await parar();
      const a = await V();
      await toque('touchStart', [[150, 200]]); for (let i = 1; i <= 10; i++) await toque('touchMove', [[150 + i * 4, 200 - i * 9]]); await toque('touchEnd', []);
      const d = await V();
      await toque('touchStart', [[170, 200], [210, 200]]); for (let i = 1; i <= 10; i++) await toque('touchMove', [[170 - i * 8, 200], [210 + i * 8, 200]]); await toque('touchEnd', []);
      const e = await V(), rol = await p.evaluate(() => [scrollX, scrollY, document.scrollingElement.scrollTop, visualViewport.scale]);
      t('arrasto move o mapa', Math.abs(d.y - a.y) > 100 && d.s === a.s); t('pinça aproxima', e.s > d.s * 3, (e.s / d.s).toFixed(2) + 'x');
      t('arrasto e pinça não rolam nem ampliam a página', rol.join() === '0,0,0,1', rol.join());
      await p.click('#b-tudo'); await parar();
      const al = await p.locator('#alca').boundingBox();
      await p.mouse.move(195, al.y + 14); await p.mouse.down(); await p.mouse.move(195, 60, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(350);
      t('lista pode ser ampliada', (await p.locator('#area-mapa').boundingBox()).height < 5); await p.screenshot({ path: `${caps}/${tela}-8-lista-ampliada.png` });
      await p.click('#alca'); await p.waitForTimeout(350);
      // fluidez com processador 4x mais lento
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const ms = await p.evaluate(async () => { const m = document.getElementById('mapa'); let n = 0; const t0 = performance.now(); for (let i = 0; i < 40; i++) { m.dispatchEvent(new WheelEvent('wheel', { deltaY: i < 20 ? -60 : 60, clientX: 180, clientY: 200, cancelable: true })); await new Promise(requestAnimationFrame); n++; } return (performance.now() - t0) / n; });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      t('zoom fluido com processador 4x mais lento (< 40 ms/quadro)', ms < 40, ms.toFixed(1) + ' ms');
      for (const aba of ['lista', 'progresso', 'meus', 'ajustes']) { await p.setViewportSize({ width: 360, height: 640 }); await p.click(`[data-aba=${aba}]`); const s = await p.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('.tela:not([hidden]), .tela:not([hidden]) .rolagem')].map(e => e.scrollWidth - e.clientWidth)]); t(`sem rolagem lateral em 360 px: ${aba}`, s[0] <= 360 && s.slice(1).every(x => x <= 0), s.join()); if (aba !== 'lista') await p.screenshot({ path: `${caps}/360-${aba}.png` }); }
      await p.setViewportSize({ width: w, height: h }); await p.click('[data-aba=lista]');
      const peq = await p.evaluate(() => [...document.querySelectorAll('button, select, input, a')].filter(e => e.offsetParent && e.id !== 'alca' && e.id !== 'arquivo').map(e => [e.id || e.textContent.trim().slice(0, 20), Math.round(e.getBoundingClientRect().height)]).filter(x => x[1] < 44));
      t('controles com 44 px de altura', !peq.length, JSON.stringify(peq.slice(0, 4)));
    } else {
      const a = await V(), c = await p.locator('#mapa').boundingBox();
      await p.mouse.move(c.x + 300, c.y + 300); await p.mouse.wheel(0, -500); await p.waitForTimeout(100); const d = await V();
      await p.mouse.down(); await p.mouse.move(c.x + 400, c.y + 350, { steps: 5 }); await p.mouse.up(); const e = await V();
      t('roda aproxima e arrasto move', d.s > a.s && e.x < d.x && e.s === d.s);
      t('página não rola', (await p.evaluate(() => scrollY + document.scrollingElement.scrollTop)) === 0);
      await p.waitForTimeout(100); await p.screenshot({ path: `${caps}/${tela}-8-zoom.png` });
      await p.focus('#mapa'); await p.keyboard.press('0'); await parar(); t('teclado: zero enquadra tudo', (await V()).s < d.s);
      await p.click('[data-aba=ajustes]'); await p.click('text=Escuro'); await p.waitForTimeout(100); await p.screenshot({ path: `${caps}/${tela}-9-escuro.png` });
      await p.click('[data-aba=lista]');
    }
    await p.click('#b-legenda'); await p.waitForTimeout(100); await p.screenshot({ path: `${caps}/${tela}-legenda.png` }); await p.locator('dialog button').click();
    // abrir sem internet
    await p.evaluate(() => navigator.serviceWorker.ready); await new Promise(r => { srv.close(r); srv.closeAllConnections(); });
    const n0 = erros.length; await p.reload().catch(() => {}); await p.waitForTimeout(500);
    t('abre com o servidor desligado e com as marcas', (await p.evaluate(() => window.__mapa ? __mapa.itens().length : 0)) >= 1000 && (await p.evaluate(k => localStorage[k], chaveM)) === bom);
    erros.length = n0;
    await servir();
    t('sem erro no console', !erros.length, erros.join(' | '));
    await ctx.close();
  }
  await b.close(); srv.close(); arquivos.forEach(f => fs.rmSync(f));
  console.log(`\n${ok} passaram, ${ruim} falharam`);
  process.exit(ruim ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
