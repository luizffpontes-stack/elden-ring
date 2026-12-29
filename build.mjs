// Monta dist/index.html (arquivo único) e dist/sw.js. Sem dependências.
// Uso: node build.mjs            -> lê dados/, grava dist/
//      node build.mjs --teste    -> lê testes/dados-teste/, grava testes/dist/ (com faixa de aviso)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const raiz = import.meta.dirname;
const teste = process.argv.includes('--teste');
const dirDados = path.join(raiz, teste ? 'testes/dados-teste' : 'dados');
const dirSaida = path.join(raiz, teste ? 'testes/dist' : 'dist');
const parar = m => { console.error('ERRO: ' + m); process.exit(1); };

for (const f of ['itens.json', 'mapa.json', 'LICENSE-coordenadas.txt'])
  if (!fs.existsSync(path.join(dirDados, f))) parar(`falta ${path.join(dirDados, f)}. O app não inventa dados: coloque o arquivo e rode de novo.`);

const lerJson = f => { try { return JSON.parse(fs.readFileSync(path.join(dirDados, f), 'utf8')); } catch (e) { return parar(`${f} não é um JSON válido: ${e.message}`); } };
const itens = lerJson('itens.json');
const mapa = lerJson('mapa.json');
const licenca = ['LICENSE-coordenadas.txt', 'LICENSE-listas.txt'].filter(f => fs.existsSync(path.join(dirDados, f))).map(f => fs.readFileSync(path.join(dirDados, f), 'utf8')).join('\n\n');

// --- conferência dos dados: erro de estrutura para o build; quantidade diferente só avisa ---
if (!Array.isArray(itens)) parar('itens.json deveria ser uma lista.');
if (!mapa.categorias || !mapa.mapa) parar('mapa.json precisa ter "categorias" e "mapa".');
const CAMADAS = ['superficie', 'subterraneo', 'dlc'];
const PRECISOES = ['exato', 'ponto_mais_proximo', 'aproximado', 'sem_ponto'];
const vistos = new Set();
for (const i of itens) {
  const q = `item ${JSON.stringify(i.id)}`;
  if (typeof i.id !== 'string' || !i.id) parar(`${q}: id ausente.`);
  if (vistos.has(i.id)) parar(`${q}: id repetido.`);
  vistos.add(i.id);
  if (typeof i.nome !== 'string' || !i.nome) parar(`${q}: sem nome.`);
  if (typeof mapa.categorias[i.categoria] !== 'string') parar(`${q}: categoria "${i.categoria}" sem nome em mapa.json.`);
  if (!PRECISOES.includes(i.precisao)) parar(`${q}: precisao "${i.precisao}" desconhecida.`);
  const temPonto = Number.isFinite(i.x) && Number.isFinite(i.y);
  if (temPonto !== (i.precisao !== 'sem_ponto')) parar(`${q}: precisao e coordenada não combinam.`);
  if (temPonto && !CAMADAS.includes(i.camada)) parar(`${q}: camada "${i.camada}" desconhecida.`);
}
for (const c of CAMADAS) {
  const m = mapa.mapa[c];
  if (!m || typeof m.contorno !== 'string' || !Array.isArray(m.regioes)) parar(`mapa.json: camada "${c}" sem contorno ou regioes.`);
  for (const r of m.regioes) if (typeof r.path !== 'string' || !r.nome || !Number.isFinite(r.x) || !Number.isFinite(r.y)) parar(`mapa.json: região incompleta em "${c}".`);
}
// O app reconhece estas três categorias pelo nome em português, porque os códigos variam.
const achar = (re, oque) => {
  const a = Object.keys(mapa.categorias).filter(k => re.test(mapa.categorias[k]));
  return a.length === 1 ? a[0] : parar(`esperava uma categoria de ${oque}, achei ${a.length}.`);
};
const papeis = { graca: achar(/gra[çc]a/i, 'Locais de Graça'), mausoleu: achar(/mausol/i, 'mausoléus'), chefe: achar(/chefe/i, 'chefes') };

const contar = f => itens.reduce((o, i) => { const k = f(i); o[k] = (o[k] || 0) + 1; return o; }, {});
const porCat = contar(i => i.categoria), porPrec = contar(i => i.precisao);
console.log(`${itens.length} itens, ${vistos.size} id únicos`);
for (const [k, n] of Object.entries(porCat).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${mapa.categorias[k]}`);
console.log('precisão:', porPrec);
const conferir = (nome, tem, quer) => { if (tem !== quer) console.warn(`AVISO: ${nome}: o texto da tarefa dizia ${quer}, o arquivo traz ${tem}. Vale o arquivo.`); };
conferir('total', itens.length, 1339);
conferir('chefes', porCat[papeis.chefe] || 0, 207);
conferir('Locais de Graça', porCat[papeis.graca] || 0, 350);
conferir('perdíveis', itens.filter(i => i.perdivel).length, 16);
Object.entries({ exato: 518, ponto_mais_proximo: 790, aproximado: 16, sem_ponto: 15 }).forEach(([k, n]) => conferir('precisão ' + k, porPrec[k] || 0, n));
[350, 207, 154, 129, 115, 84, 84, 50, 45, 40, 25, 12, 10, 10, 9, 8, 7].join() !== Object.values(porCat).sort((a, b) => b - a).join() && console.warn('AVISO: as quantidades por categoria não são as do texto da tarefa. Vale o arquivo.');
// coordenada absurda (o app não desenha o pino, mas mantém o item na lista)
for (const c of CAMADAS) {
  const l = itens.filter(i => i.camada === c && i.x !== null), med = k => l.map(i => i[k]).sort((a, b) => a - b)[l.length >> 1];
  if (l.length) for (const i of l) if (Math.abs(i.x - med('x')) > 9000 || Math.abs(i.y - med('y')) > 9000) console.warn(`AVISO: coordenada suspeita: ${i.id} "${i.nome}" (${i.x}, ${i.y})`);
}

// --- terreno pintado: vai embutido; sem ele o app desenha só o contorno ---
for (const c of CAMADAS) {
  const t = mapa.mapa[c].terreno;
  if (!t) continue;
  if (![t.x, t.y, t.largura, t.altura].every(Number.isFinite) || !/^[\w-]+\.webp$/.test(t.arquivo)) parar(`mapa.json: terreno inválido em "${c}".`);
  t.url = 'data:image/webp;base64,' + fs.readFileSync(path.join(dirDados, t.arquivo)).toString('base64');
}

// --- montagem ---
const src = f => fs.readFileSync(path.join(raiz, 'src', f), 'utf8');
const ORDEM = ['base', 'armazenamento', 'dados', 'mapa', 'lista', 'progresso', 'meus', 'ajustes', 'inicio', 'nuvem'];
const json = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const js = `(() => {\n'use strict';\nconst BASE = ${json({ itens, categorias: mapa.categorias, mapa: mapa.mapa, papeis, licenca, teste })};\n${ORDEM.map(f => `// ===== ${f}.js =====\n${src(`js/${f}.js`)}`).join('\n')}\n})();`;
if (/<\/script/i.test(js)) parar('o código contém "</script".');
const css = src('estilo.css').replace(/url\("fontes\/([^"]+)"\)/g, (_, f) => `url("data:font/woff2;base64,${fs.readFileSync(path.join(raiz, 'src/fontes', f)).toString('base64')}")`);
const html = src('index.html').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync(dirSaida, { recursive: true });
fs.writeFileSync(path.join(dirSaida, 'index.html'), html);
const versao = createHash('sha256').update(html).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(dirSaida, 'sw.js'), src('sw.js').replace('__VERSAO__', versao));
if (!teste) { // cópia que o GitHub Pages publica
  fs.mkdirSync(path.join(raiz, 'docs'), { recursive: true });
  for (const f of ['index.html', 'sw.js']) fs.copyFileSync(path.join(dirSaida, f), path.join(raiz, 'docs', f));
}
console.log(`ok: ${path.relative(raiz, dirSaida)}/index.html (${Math.round(html.length / 1024)} KB)`);
