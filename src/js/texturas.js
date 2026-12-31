// Textura de perto: o terreno pintado perde nitidez com o zoom, então o app desenha por cima
// um ladrilho a traço, próprio de cada tipo de terreno. Preso ao mundo: não desliza nem muda de tamanho.
const LADRILHO = 512, LADO_MUNDO = 300;
const ladrilhos = {};
function sorteio(n) { return () => { n = n + 0x6d2b79f5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const TRACOS = { // cada função desenha uma marca em (0,0); r() sorteia
  grama: [150, (c, r) => { for (const q of [-5, 0, 5]) { c.moveTo(q * .4, 0); c.quadraticCurveTo(q * .5, -7, q + r() * 3 - 1, -11 - r() * 6); } }],
  trigo: [110, (c, r) => { const h = 13 + r() * 6; c.moveTo(0, 0); c.lineTo(2, -h); for (let i = 1; i < 4; i++) { c.moveTo(1.5, -h + i * 3.5); c.lineTo(5, -h + i * 3.5 - 4); c.moveTo(1.5, -h + i * 3.5); c.lineTo(-2, -h + i * 3.5 - 4); } }],
  pantano: [80, (c, r) => { const w = 14 + r() * 18; c.moveTo(-w, 0); c.quadraticCurveTo(-w / 2, -5, 0, 0); c.quadraticCurveTo(w / 2, 5, w, 0); if (r() < .35) { c.moveTo(0, -3); c.lineTo(1, -20); c.moveTo(5, -3); c.lineTo(7, -15); } }],
  vulcao: [60, (c, r) => { let x = 0, y = 0, a = r() * 6.283; c.moveTo(0, 0); for (let i = 0; i < 6; i++) { a += r() * 1.6 - .8; x += Math.cos(a) * 13; y += Math.sin(a) * 13; c.lineTo(x, y); if (i === 3) { c.lineTo(x + Math.cos(a + 1) * 12, y + Math.sin(a + 1) * 12); c.moveTo(x, y); } } }],
  podre: [95, (c, r) => { const q = 3 + r() * 8; c.moveTo(q, 0); c.ellipse(0, 0, q, q * .75, 0, 0, 6.283); if (q > 6) { c.moveTo(q * .4, 0); c.arc(0, 0, q * .4, 0, 6.283); } }],
  neve: [70, (c, r) => { if (r() < .55) { const w = 16 + r() * 26; c.moveTo(-w, 3); c.quadraticCurveTo(0, -6, w, 1); } else { c.moveTo(1.2, 0); c.arc(0, 0, 1.2, 0, 6.283); } }],
  mata: [120, (c, r) => { const q = 9 + r() * 6; c.moveTo(-q, 0); c.arc(-q * .5, 0, q * .5, Math.PI, 0); c.arc(q * .5, 0, q * .5, Math.PI, 0); c.moveTo(-q * .6, 6); c.arc(0, 6, q * .55, Math.PI, 0); }],
  gruta: [75, (c, r) => { const w = 18 + r() * 24; c.moveTo(-w, 0); c.bezierCurveTo(-w / 2, -9, w / 2, 9, w, 0); if (r() < .4) { c.moveTo(4, 9); c.lineTo(0, 16); c.lineTo(-4, 9); } }],
  mar: [26, (c, r) => { for (const y of [0, 8]) { c.moveTo(-20 + y, y); c.quadraticCurveTo(-10 + y, y - 7, y, y); c.quadraticCurveTo(10 + y, y + 7, 20 + y, y); } }],
};
function ladrilho(tipo) {
  if (ladrilhos[tipo]) return ladrilhos[tipo];
  const t = document.createElement('canvas'); t.width = t.height = LADRILHO;
  const c = t.getContext('2d'), r = sorteio(tipo.length * 977 + tipo.charCodeAt(0) * 31 + tipo.charCodeAt(1));
  c.strokeStyle = tipo === 'mar' ? '#a39d85' : '#1d1812'; c.lineWidth = 1.9; c.lineCap = c.lineJoin = 'round';
  if (tipo === 'pedra') { // alvenaria: fiadas que fecham no fim do ladrilho
    const H = LADRILHO / 14;
    for (let l = 0; l < 14; l++) {
      let x = (l % 2) * 32; const de = x;
      while (x < de + LADRILHO - 1) { const w = Math.min(44 + r() * 40, de + LADRILHO - x), pula = r() < .22; const f = de + LADRILHO - x - w < 30 ? de + LADRILHO - x : w;
        if (!pula) for (const o of [0, -LADRILHO]) { c.globalAlpha = .55 + r() * .45; c.strokeRect(x + o + 2, l * H + 2, f - 4, H - 4); }
        x += f; }
    }
  } else {
    const [n, marca] = TRACOS[tipo];
    for (let i = 0; i < n; i++) {
      const x = r() * LADRILHO, y = r() * LADRILHO, semente = r() * 1e9;
      c.globalAlpha = .45 + r() * .55;
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { // repete nas bordas para emendar
        const X = x + a * LADRILHO, Y = y + b * LADRILHO;
        if (X < -90 || Y < -90 || X > LADRILHO + 90 || Y > LADRILHO + 90) continue;
        c.save(); c.translate(X, Y); c.beginPath(); marca(c, sorteio(semente)); c.stroke(); c.restore();
      }
    }
  }
  return ladrilhos[tipo] = t;
}
// g já está na escala do mundo
function texturizar(g, cam, s, W, H) {
  const forca = Math.min(1, Math.max(0, (s - .2) / .35)) * .22;
  if (!forca) return;
  const x0 = vista.x - W / 2 / s, y0 = vista.y - H / 2 / s, usar = (tipo, f) => {
    const p = g.createPattern(ladrilho(tipo), 'repeat'); p.setTransform(new DOMMatrix().scale(LADO_MUNDO / LADRILHO)); g.fillStyle = p; g.globalAlpha = f; };
  for (const r of cam.regioes) if (r.bioma && (r.bioma === 'pedra' || TRACOS[r.bioma])) { usar(r.bioma, forca * (r.bioma === 'neve' ? .75 : 1)); g.fill(r.path, 'evenodd'); }
  usar('mar', forca * .7);
  const mar = new Path2D(); mar.rect(x0, y0, W / s, H / s); mar.addPath(cam.contorno); g.fill(mar, 'evenodd');
  g.globalAlpha = 1;
}
