const $ = id => document.getElementById(id);

// Cria elementos sempre com textContent: nome digitado nunca vira HTML.
function el(tag, attrs, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f.nodeType ? f : document.createTextNode(f));
  return e;
}
function icone(nome) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
  u.setAttribute('href', '#i-' + nome); s.setAttribute('aria-hidden', 'true'); s.append(u);
  return s;
}
const num = n => n.toLocaleString('pt-BR');
const plural = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2018\u2019]/g, '').toLowerCase();
const poucoMovimento = matchMedia('(prefers-reduced-motion: reduce)');
const telaLarga = matchMedia('(min-width: 900px)');

let relogioTorrada = 0;
function torrada(texto, desfazer) {
  const t = $('torrada'), b = t.querySelector('button');
  t.querySelector('span').textContent = texto;
  b.hidden = !desfazer;
  b.onclick = () => { t.hidden = true; desfazer(); };
  t.hidden = false;
  clearTimeout(relogioTorrada);
  relogioTorrada = setTimeout(() => { t.hidden = true; }, desfazer ? 8000 : 5000);
}

function dialogo(titulo, corpo, botoes) {
  const d = $('dialogo');
  const h = el('h2', { id: 'titulo-dialogo' }, titulo);
  d.setAttribute('aria-labelledby', 'titulo-dialogo');
  d.replaceChildren(h, ...corpo, el('div', { class: 'botoes' }, botoes.map(b =>
    el('button', { type: 'button', class: b.classe || 'leve', onclick: () => { d.close(); if (b.acao) b.acao(); } }, b.texto))));
  d.showModal();
}
