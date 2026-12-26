// Rysowanie świata na canvasie. Cała grafika powstaje w kodzie.
import { W, H, idx, inMap, hash2, getB, seasonOf } from './sim.js';
import { B, upgCostOf, sizeOf } from './defs.js';
/** Skala rysunku budynku zależnie od zajmowanych pól. */
const scaleOf = (type, w = 1, h = 1) => (w > 1 ? (h > 1 ? 1.9 : 1.5) : type === 'castle' ? 1.3 : 1);
// Od kiedy budynek ma dany kłopot: dymek pokazujemy dopiero, gdy kłopot trwa, żeby nie migał.
const trouble = new Map();
const NORES_ICON = { woodcutter: 'log', forester: 'log', quarry: 'stone', mine: 'ore', goldmine: 'gold', fisher: 'food', hunter: 'food', farm: 'grain' };
function troubleOf(state, b) {
  if (!b.built || !B[b.type].worker || b.paused) return null;
  let k = null;
  if (!b.worker) k = ['pop', 'miss'];
  else if (b.st === 'nores') k = [NORES_ICON[b.type] || 'log', 'miss'];
  else if (b.st === 'noinput' && B[b.type].proc) k = [B[b.type].proc.in, 'want'];
  else if (b.st === 'full') k = [Object.keys(b.out).find(g => b.out[g] > 0) || 'plank', 'full'];
  const prev = trouble.get(b.id);
  if (!k) { if (prev) trouble.delete(b.id); return null; }
  if (!prev || prev.k !== k[1] + k[0] || prev.t > state.time) { trouble.set(b.id, { k: k[1] + k[0], t: state.time }); return null; }
  return state.time - prev.t >= (k[1] === 'full' ? 20 : 6) ? k : null;
}

export const T = 32;
const GRASS_BY_SEASON = [
  ['#8fc466', '#8cc163', '#93c86a', '#89be60'],
  ['#84b65c', '#81b35a', '#87b95f', '#7eb057'],
  ['#a9b25c', '#a5ae59', '#adb660', '#a1aa55'],
  ['#eef2f4', '#e9eef1', '#f2f5f7', '#e4eaee'],
];
const LEAF_BY_SEASON = [
  [['#4c9c44', '#73bd5c'], ['#58a54a', '#84c766']],
  [['#3e8c3a', '#56a548'], ['#4c9440', '#6cb455']],
  [['#c9772b', '#e39a3c'], ['#b5552a', '#d9772b']],
  [['#aebfbb', '#dfe9e6'], ['#b9c8c4', '#eaf1ef']],
];

function poly(ctx, pts, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fillStyle = fill; ctx.fill();
}
const OUT = '#3b2a16';

// ---------- ikony towarów ----------
export function drawGood(ctx, g, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 16, s / 16);
  ctx.lineWidth = 1; ctx.strokeStyle = OUT;
  if (g === 'log') {
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(-7, -3.5, 13, 7, 3.5); ctx.fill(); ctx.stroke();
    ell(ctx, 5, 0, 2.6, 3.5, '#e2b877'); ctx.stroke();
  } else if (g === 'plank') {
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#e8c07a' : '#d9a95b'; ctx.fillRect(-7, -5 + i * 3.5, 14, 3.2); ctx.strokeRect(-7, -5 + i * 3.5, 14, 3.2); }
  } else if (g === 'stone') {
    poly(ctx, [-7, 3, -5, -3, 0, -6, 6, -3, 7, 4, 0, 6], '#9aa0a6', OUT);
    poly(ctx, [-4, -2, 0, -5, 3, -3, -1, -1], '#c3c8cd');
  } else if (g === 'food') {
    ctx.fillStyle = '#d99a4a'; ctx.beginPath(); ctx.ellipse(0, 1, 7, 4.5, 0, 0, 6.2832); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#9a6223'; ctx.beginPath();
    for (const dx of [-3, 0, 3]) { ctx.moveTo(dx - 1, -1.5); ctx.lineTo(dx + 1, 2.5); }
    ctx.stroke();
  } else if (g === 'grain') {
    ctx.strokeStyle = '#a9791f'; ctx.lineWidth = 1.3; ctx.beginPath();
    for (const dx of [-4, 0, 4]) { ctx.moveTo(dx * 0.4, 7); ctx.lineTo(dx, -3); } ctx.stroke();
    ctx.strokeStyle = OUT; ctx.lineWidth = 0.8;
    for (const dx of [-4, 0, 4]) { ell(ctx, dx, -4, 1.8, 3.2, '#f0c53a'); ctx.stroke(); }
    ctx.fillStyle = '#b5483a'; ctx.fillRect(-3, 2, 6, 1.8);
  } else if (g === 'flour') {
    poly(ctx, [-5, 6, -6, -2, -3, -5, 3, -5, 6, -2, 5, 6], '#f4efe2', OUT);
    poly(ctx, [-3, -5, -4, -7.5, 4, -7.5, 3, -5], '#e0d8c2', OUT);
    ctx.fillStyle = '#c9a66b'; ctx.fillRect(-2.5, 0, 5, 2);
  } else if (g === 'ore') {
    poly(ctx, [-7, 4, -5, -3, 0, -6, 6, -2, 7, 4, 0, 6], '#5b4a44', OUT);
    for (const [x, y] of [[-3, -1], [2, -3], [3, 2], [-2, 3]]) ell(ctx, x, y, 1.5, 1.2, '#d9772b');
  } else if (g === 'tool') {
    ctx.save(); ctx.rotate(-0.6);
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-1.3, -3, 2.6, 11); ctx.strokeRect(-1.3, -3, 2.6, 11);
    ctx.fillStyle = '#aeb5bc'; ctx.fillRect(-5.5, -7, 11, 5); ctx.strokeRect(-5.5, -7, 11, 5);
    ctx.restore();
  } else if (g === 'pig') {
    ell(ctx, 0, 1, 6.5, 4.5, '#f2a7b0'); ctx.stroke();
    ell(ctx, 5.5, 0, 2.6, 2.4, '#f7bcc3'); ctx.stroke();
    poly(ctx, [-2, -3, 0, -6.5, 2, -3], '#e58a96', OUT);
    ctx.fillStyle = OUT; ctx.fillRect(-4, 5, 1.6, 2.5); ctx.fillRect(2, 5, 1.6, 2.5); ctx.fillRect(5, -0.8, 1, 1);
  } else if (g === 'beer') {
    ctx.fillStyle = '#e2a53a'; ctx.fillRect(-5, -3, 8, 9); ctx.strokeRect(-5, -3, 8, 9);
    ctx.beginPath(); ctx.arc(4, 1.5, 3, -1.3, 1.3); ctx.stroke();
    ell(ctx, -3, -4, 2.4, 2, '#fff8e6'); ctx.stroke(); ell(ctx, 1, -4.4, 2.6, 2.2, '#fff8e6'); ctx.stroke();
  } else if (g === 'gold') {
    poly(ctx, [-7, 4, -5, -2, -1, -5, 3, -1, 2, 5], '#f2c230', OUT);
    poly(ctx, [1, 5, 2, -1, 6, -2, 7, 4], '#e0a91f', OUT);
    poly(ctx, [-4, -1, -1, -4, 1, -2], '#fff1a8');
  } else if (g === 'coin') {
    ell(ctx, 1.5, 1.5, 5.5, 5.5, '#c9931a'); ctx.stroke();
    ell(ctx, -0.5, -0.5, 5.5, 5.5, '#f2c230'); ctx.stroke();
    ctx.strokeStyle = '#a9791f'; ctx.beginPath(); ctx.arc(-0.5, -0.5, 3, 0, 6.2832); ctx.stroke();
  } else if (g === 'pop') {
    ctx.fillStyle = '#3f6fb5'; ctx.beginPath(); ctx.roundRect(-4, -1, 8, 8, 2); ctx.fill(); ctx.stroke();
    ell(ctx, 0, -4, 3.2, 3.2, '#f0c9a0'); ctx.stroke();
  }
  ctx.restore();
}

// ---------- budynki ----------
function box(ctx, w, h, wall, roofH, roof, over = 3) {
  ctx.fillStyle = wall; ctx.fillRect(-w / 2, -h, w, h);
  ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -h, w, h);
  poly(ctx, [-w / 2 - over, -h, 0, -h - roofH, w / 2 + over, -h], roof, OUT);
}
function door(ctx, x, w = 5, h = 8, c = '#5a3a1c') { ctx.fillStyle = c; ctx.fillRect(x - w / 2, -h, w, h); }
function win(ctx, x, y) { ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.strokeStyle = OUT; ctx.strokeRect(x - 2, y - 2, 4, 4); }

/** Rysuje budynek; (cx, by) to środek podstawy, u = rozmiar pola. */
export function drawBuilding(ctx, type, cx, by, u, t = 0, lvl = 1) {
  ctx.save(); ctx.translate(cx, by); ctx.scale(u / 32, u / 32);
  ell(ctx, 0, 0, 15, 4.5, 'rgba(0,0,0,.22)');
  switch (type) {
    case 'hq':
      box(ctx, 28, 15, '#cfc6b4', 11, '#b5483a', 3);
      ctx.strokeStyle = 'rgba(59,42,22,.25)'; ctx.beginPath();
      for (let y = -11; y < 0; y += 4) { ctx.moveTo(-14, y); ctx.lineTo(14, y); } ctx.stroke();
      door(ctx, 0, 8, 10); win(ctx, -9, -8); win(ctx, 9, -8);
      ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, -37); ctx.stroke();
      { const f = Math.sin(t * 3) * 1.2; poly(ctx, [0, -37, 8, -35 + f, 0, -32], '#f2c230', OUT); }
      break;
    case 'woodcutter':
      box(ctx, 18, 11, '#a0723f', 9, '#4f7a3a');
      door(ctx, -3); win(ctx, 5, -6);
      for (const [x, y] of [[11, -2], [14, -2], [12.5, -5]]) { ell(ctx, x, y, 2, 2, '#e2b877'); ctx.strokeStyle = OUT; ctx.stroke(); }
      break;
    case 'forester':
      box(ctx, 16, 11, '#b08650', 10, '#2f6b45');
      door(ctx, 0);
      ctx.fillStyle = '#6b4424'; ctx.fillRect(11, -5, 1.6, 5);
      poly(ctx, [8, -4, 12, -13, 16, -4], '#3d8a4c', OUT);
      break;
    case 'sawmill':
      box(ctx, 26, 11, '#b98b55', 7, '#6c7f8c', 2);
      ctx.fillStyle = '#5a3a1c'; ctx.fillRect(-11, -8, 9, 8);
      ell(ctx, 6, -6, 4.5, 4.5, '#d9dde0'); ctx.strokeStyle = OUT; ctx.stroke();
      ctx.save(); ctx.translate(6, -6); ctx.rotate(t * 2); ctx.beginPath();
      for (let i = 0; i < 4; i++) { ctx.rotate(0.785); ctx.moveTo(-4.5, 0); ctx.lineTo(4.5, 0); } ctx.stroke(); ctx.restore();
      break;
    case 'quarry':
      box(ctx, 17, 10, '#a9aeb3', 7, '#6b5a48');
      door(ctx, 0, 6, 7, '#3b2a16');
      poly(ctx, [9, 0, 11, -5, 15, -6, 17, 0], '#8d9399', OUT);
      poly(ctx, [-17, 0, -15, -4, -11, 0], '#9aa0a6', OUT);
      break;
    case 'farm':
      box(ctx, 22, 12, '#b5483a', 9, '#7a5230');
      ctx.fillStyle = '#f3e6c8'; ctx.fillRect(-5, -9, 10, 9); ctx.strokeStyle = '#b5483a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(5, 0); ctx.moveTo(5, -9); ctx.lineTo(-5, 0); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = OUT; ctx.strokeRect(-5, -9, 10, 9);
      break;
    case 'hunter':
      box(ctx, 16, 10, '#8a6a45', 9, '#5d6b2f');
      door(ctx, -2);
      ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(11, -8, 6, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = OUT; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(13.2, -13.6); ctx.lineTo(13.2, -2.4); ctx.stroke();
      break;
    case 'port':
      ctx.fillStyle = '#b08a55'; ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1; ctx.fillRect(-15, -4, 30, 5); ctx.strokeRect(-15, -4, 30, 5);
      ctx.fillStyle = '#5a3a1c'; for (const x of [-13, -4, 5, 13]) ctx.fillRect(x - 1, -1, 2, 5);
      ctx.translate(-6, -4); box(ctx, 13, 8, '#c8a56e', 7, '#3f78a8'); door(ctx, 0, 4, 5); ctx.translate(6, 4);
      if (lvl) {   // łódź przy pomoście
        poly(ctx, [4, -6, 16, -6, 13.5, -1.5, 6.5, -1.5], '#8a5a2b', OUT);
        ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(10, -6); ctx.lineTo(10, -20); ctx.stroke();
        poly(ctx, [10.8, -19, 10.8, -8, 16.5, -8], '#f5efe0', OUT);
      }
      break;
    case 'fisher':
      box(ctx, 16, 10, '#a9825a', 9, '#3f78a8');
      door(ctx, -2);
      ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(15, -17); ctx.stroke();
      ctx.strokeStyle = OUT; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(15, -17); ctx.lineTo(15, -7); ctx.stroke();
      ell(ctx, 15, -5.5, 2.8, 1.6, '#9fc4dd'); ctx.lineWidth = 0.8; ctx.stroke();
      poly(ctx, [17.5, -5.5, 19.5, -7.2, 19.5, -3.8], '#9fc4dd', OUT);
      break;
    case 'mill':
      poly(ctx, [-8, 0, -6, -19, 6, -19, 8, 0], '#e8dcc0', OUT);
      poly(ctx, [-8, -19, 0, -27, 8, -19], '#8a5a2b', OUT);
      door(ctx, 0, 5, 7);
      ctx.save(); ctx.translate(0, -19); ctx.rotate(t * 0.9);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(1.5708); ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -14); ctx.stroke();
        ctx.fillStyle = '#f4efe2'; ctx.fillRect(0.6, -14, 4, 9); ctx.strokeStyle = OUT; ctx.lineWidth = 0.7; ctx.strokeRect(0.6, -14, 4, 9);
      }
      ctx.restore(); ell(ctx, 0, -19, 1.6, 1.6, '#5a3a1c');
      break;
    case 'bakery':
      ctx.fillStyle = '#9a8f84'; ctx.fillRect(-9, -25, 5, 10); ctx.strokeStyle = OUT; ctx.strokeRect(-9, -25, 5, 10);
      { const k = (t * 0.6) % 1; ell(ctx, -6.5 + k * 3, -27 - k * 8, 2 + k * 2, 2 + k * 2, `rgba(255,255,255,${0.55 * (1 - k)})`); }
      box(ctx, 20, 11, '#e9c98f', 9, '#a8552f');
      door(ctx, -5); 
      ctx.fillStyle = '#5a3a1c'; ctx.beginPath(); ctx.arc(4, -1, 4.5, 3.1416, 0); ctx.fill();
      ctx.fillStyle = '#f2913a'; ctx.beginPath(); ctx.arc(4, -1, 3, 3.1416, 0); ctx.fill();
      break;
    case 'mine':
      poly(ctx, [-15, 0, -10, -13, -2, -18, 8, -15, 15, 0], '#7c6f66', OUT);
      poly(ctx, [-7, -11, -2, -16, 4, -13, -3, -9], '#958980');
      ctx.fillStyle = '#20150a'; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, -7); ctx.arc(0, -7, 5, 3.1416, 0); ctx.lineTo(5, 0); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, -10); ctx.lineTo(6, -10); ctx.lineTo(6, 0); ctx.stroke();
      for (const [x, y] of [[10, -4], [-10, -5]]) ell(ctx, x, y, 1.6, 1.3, '#d9772b');
      break;
    case 'smithy':
      ctx.fillStyle = '#6f6862'; ctx.fillRect(5, -24, 5, 10); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(5, -24, 5, 10);
      { const k = (t * 0.7) % 1; ell(ctx, 7.5 + k * 2, -26 - k * 8, 2 + k * 2, 2 + k * 2, `rgba(60,60,60,${0.5 * (1 - k)})`); }
      box(ctx, 20, 11, '#9a9189', 8, '#4a4541');
      ctx.fillStyle = '#20150a'; ctx.fillRect(-8, -8, 8, 8);
      ell(ctx, -4, -2, 2.5, 2 + Math.sin(t * 9) * 0.5, '#f2913a');
      ctx.fillStyle = '#3b3b3b'; ctx.fillRect(3, -4, 6, 2); ctx.fillRect(5, -2, 2, 2); ctx.fillRect(4, 0, 4, -0.8);
      break;
    case 'store':
      box(ctx, 26, 12, '#c9a66b', 8, '#7a5230', 2);
      ctx.strokeStyle = 'rgba(59,42,22,.3)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = -9; x <= 9; x += 4.5) { ctx.moveTo(x, -12); ctx.lineTo(x, 0); } ctx.stroke();
      ctx.fillStyle = '#5a3a1c'; ctx.fillRect(-5, -9, 10, 9);
      ctx.fillStyle = '#e8c07a'; ctx.strokeStyle = OUT; ctx.fillRect(9, -5, 5, 5); ctx.strokeRect(9, -5, 5, 5); ctx.fillRect(14, -4, 4, 4); ctx.strokeRect(14, -4, 4, 4);
      break;
    case 'ranch':
      box(ctx, 15, 9, '#a9825a', 7, '#b5483a', 2);
      ctx.translate(-3, 0); door(ctx, 0, 5, 6); ctx.translate(3, 0);
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(8, -6); ctx.lineTo(8, 0); ctx.moveTo(13, -6); ctx.lineTo(13, 0); ctx.moveTo(18, -6); ctx.lineTo(18, 0); ctx.moveTo(8, -4.5); ctx.lineTo(18, -4.5); ctx.moveTo(8, -1.8); ctx.lineTo(18, -1.8); ctx.stroke();
      ell(ctx, 13, -2.6, 3.2, 2.2, '#f2a7b0'); ctx.strokeStyle = OUT; ctx.lineWidth = 0.7; ctx.stroke();
      break;
    case 'butcher':
      box(ctx, 18, 11, '#ead9c4', 9, '#8f2f2f');
      door(ctx, -4);
      ctx.fillStyle = '#f3e6c8'; ctx.fillRect(1, -9, 7, 6); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(1, -9, 7, 6);
      ell(ctx, 3.2, -5.5, 1.1, 2, '#c7524a'); ell(ctx, 5.8, -5.5, 1.1, 2, '#c7524a');
      break;
    case 'brewery':
      box(ctx, 20, 12, '#c8a56e', 8, '#6b4a2b', 2);
      door(ctx, -5);
      ell(ctx, 4, -5, 4.5, 4.5, '#a9723a'); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = '#5a3a1c'; ctx.beginPath(); ctx.arc(4, -5, 2.6, 0, 6.2832); ctx.moveTo(-0.5, -5); ctx.lineTo(8.5, -5); ctx.stroke();
      break;
    case 'tavern':
      ctx.fillStyle = '#8c6a4a'; ctx.fillRect(-9, -25, 4, 9); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(-9, -25, 4, 9);
      box(ctx, 24, 13, '#efe0bd', 10, '#7a4a2b', 2);
      ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-12, -7); ctx.lineTo(12, -7); ctx.moveTo(-6, -13); ctx.lineTo(-6, 0); ctx.moveTo(6, -13); ctx.lineTo(6, 0); ctx.stroke();
      door(ctx, 0, 6, 8); win(ctx, -9, -4); 
      ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(12, -11); ctx.lineTo(17, -11); ctx.stroke();
      ctx.fillStyle = '#e2a53a'; ctx.fillRect(14, -10.5, 4, 5); ctx.strokeRect(14, -10.5, 4, 5); ell(ctx, 16, -10.8, 2.2, 1.2, '#fff8e6');
      break;
    case 'goldmine':
      poly(ctx, [-15, 0, -10, -13, -2, -18, 8, -15, 15, 0], '#8c8377', OUT);
      poly(ctx, [-7, -11, -2, -16, 4, -13, -3, -9], '#a59c90');
      ctx.fillStyle = '#20150a'; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, -7); ctx.arc(0, -7, 5, 3.1416, 0); ctx.lineTo(5, 0); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, -10); ctx.lineTo(6, -10); ctx.lineTo(6, 0); ctx.stroke();
      for (const [x, y] of [[10, -4], [-10, -5], [8, -10], [-11, -1]]) ell(ctx, x, y, 1.6, 1.3, '#f2c230');
      break;
    case 'mint':
      box(ctx, 20, 12, '#cfc6b4', 8, '#5c6f5a', 2);
      ctx.fillStyle = '#b9b0a0'; ctx.fillRect(-9, -12, 2.5, 12); ctx.fillRect(6.5, -12, 2.5, 12);
      door(ctx, 0, 5, 7);
      ell(ctx, 0, -15.5, 3.2, 3.2, '#f2c230'); ctx.strokeStyle = OUT; ctx.lineWidth = 0.9; ctx.stroke();
      break;
    case 'market':
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-12, -14, 1.8, 14); ctx.fillRect(10.2, -14, 1.8, 14);
      ctx.fillStyle = '#c9a66b'; ctx.fillRect(-12, -6, 24, 6); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(-12, -6, 24, 6);
      for (let i = 0; i < 6; i++) poly(ctx, [-14 + i * 4.67, -14, -14 + (i + 1) * 4.67, -14, -13 + (i + 1) * 4.67 - 1, -19, -13 + i * 4.67 + 1, -19], i % 2 ? '#f4efe2' : '#b5483a', OUT);
      ell(ctx, -6, -7.5, 2.2, 2, '#d9772b'); ell(ctx, -1, -7.5, 2.2, 2, '#f0c53a'); ell(ctx, 5, -7.5, 2.6, 2, '#6fb04a');
      break;
    case 'castle': {
      const wall = '#b9b3a8', dark = '#8d877d', roof = '#4a5f8a';
      const tower = (x, w, h, flag) => {
        ctx.fillStyle = wall; ctx.fillRect(x - w / 2, -h, w, h); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(x - w / 2, -h, w, h);
        for (let k = 0; k < 3; k++) { ctx.fillStyle = wall; ctx.fillRect(x - w / 2 - 1 + k * (w + 2 - 3) / 2, -h - 3, 3, 3); ctx.strokeRect(x - w / 2 - 1 + k * (w + 2 - 3) / 2, -h - 3, 3, 3); }
        ctx.fillStyle = '#3b2a16'; ctx.fillRect(x - 1, -h + 4, 2, 4);
        if (flag) { poly(ctx, [x - w / 2 - 1, -h - 3, x, -h - 12, x + w / 2 + 1, -h - 3], roof, OUT); ctx.beginPath(); ctx.moveTo(x, -h - 12); ctx.lineTo(x, -h - 19); ctx.stroke(); poly(ctx, [x, -h - 19, x + 6, -h - 17 + Math.sin(t * 3 + x), x, -h - 15], '#f2c230', OUT); }
      };
      if (lvl >= 3) { tower(-15, 8, 20 + (lvl >= 4 ? 5 : 0), lvl >= 4); tower(15, 8, 20 + (lvl >= 4 ? 5 : 0), lvl >= 4); }
      ctx.fillStyle = dark; ctx.fillRect(-14, -12, 28, 12); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(-14, -12, 28, 12);
      for (let k = 0; k < 6; k++) { ctx.fillStyle = dark; ctx.fillRect(-14 + k * 5, -15, 3, 3); ctx.strokeRect(-14 + k * 5, -15, 3, 3); }
      tower(0, 12, lvl >= 2 ? 26 : 17, lvl >= 2);
      ctx.fillStyle = '#3b2a16'; ctx.beginPath(); ctx.moveTo(-3.5, 0); ctx.lineTo(-3.5, -6); ctx.arc(0, -6, 3.5, 3.1416, 0); ctx.lineTo(3.5, 0); ctx.fill();
      break;
    }
    case 'school':
      box(ctx, 22, 12, '#e8d8b8', 9, '#3f6f8f', 2);
      door(ctx, -5); win(ctx, 4, -6);
      ctx.fillStyle = '#8c6a4a'; ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.fillRect(-2, -29, 4, 6); ctx.strokeRect(-2, -29, 4, 6);
      ell(ctx, 0, -25.5, 1.4, 1.6, '#f2c230');
      break;
    case 'tower':
      ctx.strokeStyle = OUT; ctx.lineWidth = 1;
      poly(ctx, [-6, 0, -5, -20, 5, -20, 6, 0], '#b9b0a0', OUT);
      ctx.fillStyle = '#5a3a1c'; ctx.fillRect(-2, -6, 4, 6); ctx.fillRect(-1, -15, 2, 4);
      ctx.fillStyle = '#d6cfc2'; ctx.fillRect(-8, -24, 16, 5); ctx.strokeRect(-8, -24, 16, 5);
      for (const x of [-8, -2.5, 3]) { ctx.fillRect(x, -27.5, 5, 3.5); ctx.strokeRect(x, -27.5, 5, 3.5); }
      ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(0, -36); ctx.stroke(); poly(ctx, [0, -36, 7, -34, 0, -32], '#b5483a', OUT);
      break;
    case 'barracks':
      box(ctx, 26, 12, '#b9b0a0', 8, '#6e3b3b', 2);
      door(ctx, 0, 6, 8);
      for (const x of [-9, 9]) { poly(ctx, [x - 3, -9, x + 3, -9, x + 3, -5, x, -2, x - 3, -5], '#b5483a', OUT); }
      ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(13, -24); ctx.stroke(); poly(ctx, [13, -24, 20, -22, 13, -20], '#b5483a', OUT);
      break;
    case 'well':
      ctx.fillStyle = '#9aa0a6'; ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.fillRect(-7, -7, 14, 7); ctx.strokeRect(-7, -7, 14, 7);
      ell(ctx, 0, -7, 7, 2.6, '#3b6f96'); ctx.stroke();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-6, -17); ctx.moveTo(6, -7); ctx.lineTo(6, -17); ctx.stroke();
      poly(ctx, [-9, -16, 0, -22, 9, -16], '#b5483a', OUT);
      break;
    case 'garden':
      ell(ctx, 0, -4, 12, 6, '#6b4a2b'); ell(ctx, 0, -5, 10.5, 4.8, '#5aa548');
      for (const [x, y, c] of [[-6, -5, '#e5484d'], [-1, -7, '#f2c230'], [4, -4, '#e879c4'], [-3, -3, '#fff'], [7, -6, '#e5484d'], [1, -3, '#f2c230']]) ell(ctx, x, y, 1.7, 1.7, c);
      break;
    case 'statue':
      ctx.strokeStyle = OUT; ctx.lineWidth = 1;
      ctx.fillStyle = '#b9b0a0'; ctx.fillRect(-7, -5, 14, 5); ctx.strokeRect(-7, -5, 14, 5);
      ctx.fillStyle = '#d6cfc2'; ctx.fillRect(-4.5, -9, 9, 4); ctx.strokeRect(-4.5, -9, 9, 4);
      poly(ctx, [-3.5, -9, -3, -19, 3, -19, 3.5, -9], '#e6e0d4', OUT);
      ell(ctx, 0, -22, 3, 3, '#e6e0d4'); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -17); ctx.lineTo(7, -23); ctx.stroke();
      break;
    case 'house':
      ctx.fillStyle = '#8c6a4a'; ctx.fillRect(4, -22, 4, 8); ctx.strokeStyle = OUT; ctx.strokeRect(4, -22, 4, 8);
      box(ctx, 18, 11, '#f0e2c0', 10, '#d07a35');
      door(ctx, -4); win(ctx, 4, -6);
      break;
  }
  ctx.restore();
}

function drawSite(ctx, b, cx, by) {
  const cost = B[b.type].cost;
  let need = 0, got = 0;
  for (const g in cost) { need += cost[g]; got += Math.min(cost[g], b.del[g] || 0); }
  ctx.save(); ctx.translate(cx, by);
  ell(ctx, 0, 0, 14, 4, 'rgba(0,0,0,.18)');
  ctx.fillStyle = '#c9b48a'; ctx.fillRect(-12, -3, 24, 3); ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.strokeRect(-12, -3, 24, 3);
  if (b.prog > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(-20, -40 * b.prog, 40, 40 * b.prog + 6); ctx.clip();
    ctx.globalAlpha = 0.9; ctx.translate(-cx, -by); drawBuilding(ctx, b.type, cx, by, T); ctx.restore();
  }
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.5; ctx.beginPath();
  ctx.moveTo(-11, 0); ctx.lineTo(-11, -18); ctx.moveTo(11, 0); ctx.lineTo(11, -18); ctx.moveTo(-13, -12); ctx.lineTo(13, -12);
  ctx.stroke();
  // pasek postępu: materiały, potem budowa
  const p = need ? (got / need) * 0.5 + b.prog * 0.5 : b.prog;
  ctx.fillStyle = 'rgba(59,42,22,.75)'; ctx.fillRect(-12, -25, 24, 4);
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-11, -24, 22 * p, 2);
  ctx.restore();
}

// ---------- drzewa, skały, osadnicy ----------
function drawTree(ctx, x, y, v, young, se) {
  const px = x * T + T / 2 + (hash2(x, y, 5) - 0.5) * 8, py = y * T + T - 4 + (hash2(x, y, 6) - 0.5) * 6;
  const s = young ? 0.45 : 0.85 + hash2(x, y, 7) * 0.3;
  ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
  ell(ctx, 0, 0, 9, 3, 'rgba(0,0,0,.2)');
  ctx.fillStyle = '#6b4424'; ctx.fillRect(-1.5, -8, 3, 8);
  if (v < 0.45) {
    for (let i = 0; i < 3; i++) poly(ctx, [-10 + i * 2, -6 - i * 7, 0, -20 - i * 7, 10 - i * 2, -6 - i * 7], i === 2 ? (se === 3 ? '#f2f6f7' : '#3f8a55') : '#2f7446', '#1f4f30');
  } else {
    const c = LEAF_BY_SEASON[se][v < 0.75 ? 0 : 1];
    ell(ctx, -5, -12, 7, 6, c[0]); ell(ctx, 5, -12, 7, 6, c[0]); ell(ctx, 0, -18, 8, 7, c[0]);
    ell(ctx, -2, -19, 5, 4, c[1]);
  }
  ctx.restore();
}
function drawOre(ctx, x, y, amt, gold) {
  const px = x * T + T / 2, py = y * T + T - 6, s = 0.6 + Math.min(1, amt / 20) * 0.45;
  ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
  ell(ctx, 0, 2, 13, 4, 'rgba(0,0,0,.2)');
  poly(ctx, [-13, 2, -9, -9, -1, -13, 7, -10, 13, 2], gold ? '#8c8377' : '#5b4a44', '#2e2420');
  poly(ctx, [-8, -7, -1, -12, 3, -8, -4, -4], gold ? '#a59c90' : '#76625a');
  for (const [ox, oy] of [[-6, -2], [1, -5], [6, -3], [-1, 0], [8, 0]]) ell(ctx, ox, oy, 2, 1.5, gold ? '#f2c230' : '#d9772b');
  ctx.restore();
}
function drawRock(ctx, x, y, amt) {
  const px = x * T + T / 2, py = y * T + T - 6, s = 0.6 + Math.min(1, amt / 14) * 0.5;
  ctx.save(); ctx.translate(px, py); ctx.scale(s, s);
  ell(ctx, 0, 2, 13, 4, 'rgba(0,0,0,.2)');
  poly(ctx, [-13, 2, -10, -8, -3, -14, 5, -12, 12, -5, 13, 2], '#8f959b', '#4d5257');
  poly(ctx, [-9, -7, -3, -13, 2, -9, -4, -4], '#b9bec3');
  poly(ctx, [3, 2, 5, -6, 11, -4, 12, 2], '#a3a9ae', '#4d5257');
  ctx.restore();
}
const TUNIC = { woodcutter: '#4f7a3a', forester: '#2f6b45', sawmill: '#8a5a2b', quarry: '#7d848a', farm: '#c9a227', hunter: '#5d6b2f', fisher: '#3f78a8', mill: '#e8dcc0', bakery: '#f4efe2', mine: '#5b4a44', smithy: '#3b3b3b', ranch: '#e58a96', butcher: '#8f2f2f', brewery: '#a9723a', tavern: '#7a4a2b', goldmine: '#c9931a', mint: '#5c6f5a' };
function drawRaider(ctx, state, r, t) {
  const px = r.x * T, py = r.y * T + 4, bob = Math.abs(Math.sin(t * 10 + r.id)) * 1.5, l = Math.sin(t * 12 + r.id) * 1.8;
  if (state.time - r.hitT < 0.15) {   // strzał z wieży
    const g = getB(state, r.by);
    if (g) { ctx.strokeStyle = 'rgba(255,240,180,.9)'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -t * 60; ctx.beginPath(); ctx.moveTo(g.x * T + T / 2, g.y * T + 4); ctx.lineTo(px, py - 8); ctx.stroke(); ctx.setLineDash([]); }
  }
  ell(ctx, px, py, 4, 1.6, 'rgba(0,0,0,.25)');
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.beginPath();
  ctx.moveTo(px - 1.2, py - 3); ctx.lineTo(px - 1.2 + l, py); ctx.moveTo(px + 1.2, py - 3); ctx.lineTo(px + 1.2 - l, py); ctx.stroke();
  ctx.fillStyle = '#4a2a2a'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.roundRect(px - 3, py - 9 - bob, 6, 7, 1.5); ctx.fill(); ctx.stroke();
  ell(ctx, px, py - 11.5 - bob, 2.8, 2.8, '#f0c9a0'); ctx.stroke();
  ctx.fillStyle = '#7a1f1f'; ctx.beginPath(); ctx.arc(px, py - 12 - bob, 3.1, 3.1416, 0); ctx.fill(); ctx.stroke();
  if (r.st === 'out') { ell(ctx, px - r.face * 4, py - 8 - bob, 3, 3.4, '#c9a66b'); ctx.stroke(); }
  ctx.fillStyle = '#2b1a1a'; ctx.fillRect(px - 4, py - 18 - bob, 8, 1.8); ctx.fillStyle = '#e5484d'; ctx.fillRect(px - 4, py - 18 - bob, 8 * Math.max(0, r.hp / 5), 1.8);
}
function drawSettler(ctx, state, s, t) {
  const px = s.x * T, py = s.y * T + 4;
  const moving = s.path && s.path.length > 0;
  const acting = s.task && (s.task.ph === 'act' || s.task.ph === 'do');
  const bob = moving ? Math.abs(Math.sin(t * 10 + s.id)) * 1.5 : acting ? Math.abs(Math.sin(t * 8)) * 2 : 0;
  let col = '#3f6fb5';
  if (s.task && s.task.k === 'build') col = '#d07a35';
  else if (s.bid) { const b = getB(state, s.bid); if (b) col = TUNIC[b.type] || col; }
  ell(ctx, px, py, 4, 1.6, 'rgba(0,0,0,.25)');
  if (moving) {
    const l = Math.sin(t * 12 + s.id) * 1.8;
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.beginPath();
    ctx.moveTo(px - 1.2, py - 3); ctx.lineTo(px - 1.2 + l, py); ctx.moveTo(px + 1.2, py - 3); ctx.lineTo(px + 1.2 - l, py); ctx.stroke();
  }
  ctx.fillStyle = col; ctx.strokeStyle = OUT; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.roundRect(px - 3, py - 9 - bob, 6, 7, 1.5); ctx.fill(); ctx.stroke();
  ell(ctx, px, py - 11.5 - bob, 2.8, 2.8, '#f0c9a0'); ctx.stroke();
  if (s.carry) drawGood(ctx, s.carry, px, py - 17 - bob, 9);
  else if (acting) {
    const a = Math.sin(t * 8) * 0.8 - 0.4;
    ctx.save(); ctx.translate(px + s.face * 3, py - 7 - bob); ctx.rotate(a * s.face);
    ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s.face * 6, -5); ctx.stroke();
    ctx.fillStyle = '#c3c8cd'; ctx.fillRect(s.face * 6 - 1.5, -7, 3, 3);
    ctx.restore();
  }
}

// ---------- świat ----------
// ---------- żywa mapa: tylko dla oka, bez wpływu na grę ----------
const SMOKE = { hq: [7, -30], house: [6, -24], bakery: [-6, -26], smithy: [6, -26], tavern: [-7, -27], brewery: [0, -24], butcher: [0, -24], mint: [0, -24] };
export const DAY_LEN = 200;
/** Jak ciemno jest teraz (0 dzień, 1 środek nocy). Noc to ostatnia ćwiartka doby. */
export function nightOf(time) {
  const p = (time % DAY_LEN) / DAY_LEN;
  if (p < 0.74) return 0;
  return Math.min(1, (p - 0.74) / 0.05, (1 - p) / 0.05);
}
function drawDeer(ctx, px, py, face, t, a) {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(px, py); ctx.scale(face, 1);
  ell(ctx, 0, 4, 6, 1.6, 'rgba(0,0,0,.2)');
  ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 1.3; ctx.beginPath();
  const l = Math.sin(t * 3) * 0.8;
  ctx.moveTo(-3, 0); ctx.lineTo(-3 + l, 4); ctx.moveTo(3, 0); ctx.lineTo(3 - l, 4); ctx.stroke();
  ell(ctx, 0, -2, 5.5, 3.2, '#b07a45'); ctx.strokeStyle = OUT; ctx.lineWidth = 0.7; ctx.stroke();
  ell(ctx, 6, -6, 2.2, 2, '#b07a45'); ctx.stroke();
  ell(ctx, -5.2, -3, 1.2, 1.2, '#f5efe0');
  ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(6, -8); ctx.lineTo(5, -12); ctx.moveTo(5.5, -10); ctx.lineTo(3.8, -11); ctx.moveTo(7, -8); ctx.lineTo(8.5, -12); ctx.moveTo(7.8, -10); ctx.lineTo(9.6, -10.6); ctx.stroke();
  ctx.restore();
}
export function render(ctx, state, cam, vw, vh, ui, now) {
  const t = now / 1000, z = cam.z;
  const se = seasonOf(state), GRASS = GRASS_BY_SEASON[se];
  ctx.fillStyle = se === 3 ? '#8fbbd6' : '#4f93c4'; ctx.fillRect(0, 0, vw, vh);
  ctx.save();
  ctx.translate(vw / 2, vh / 2); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
  const x0 = Math.max(0, Math.floor((cam.x - vw / 2 / z) / T) - 1), x1 = Math.min(W - 1, Math.ceil((cam.x + vw / 2 / z) / T) + 1);
  const y0 = Math.max(0, Math.floor((cam.y - vh / 2 / z) / T) - 1), y1 = Math.min(H - 1, Math.ceil((cam.y + vh / 2 / z) / T) + 2);
  const { terrain, tree, rock, road, field, bld } = state;
  const water = (x, y) => !inMap(x, y) || terrain[idx(x, y)] === 1;

  // ziemia i woda
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y), px = x * T, py = y * T, h = hash2(x, y, 1);
    if (terrain[i] === 1) {
      const a = 0.12 + 0.1 * Math.sin(t * 1.3 + h * 6.28);
      ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.2; ctx.beginPath();
      const wx = px + 6 + h * 14, wy = py + 8 + hash2(x, y, 2) * 16;
      ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 4, wy - 3, wx + 8, wy); ctx.stroke();
      continue;
    }
    ctx.fillStyle = GRASS[(h * 4) | 0]; ctx.fillRect(px, py, T + 0.6, T + 0.6);
    if (h > 0.6 && !field[i] && !road[i]) {
      ctx.strokeStyle = se === 3 ? 'rgba(120,140,150,.35)' : 'rgba(40,90,30,.35)'; ctx.lineWidth = 1; ctx.beginPath();
      const gx = px + 5 + hash2(x, y, 3) * 20, gy = py + 8 + hash2(x, y, 4) * 18;
      ctx.moveTo(gx, gy); ctx.lineTo(gx - 1.5, gy - 4); ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 3, gy - 4); ctx.stroke();
    }
    // piaszczysty brzeg
    ctx.fillStyle = '#e3d3a1';
    if (water(x, y - 1)) ctx.fillRect(px, py, T, 4);
    if (water(x, y + 1)) ctx.fillRect(px, py + T - 4, T, 4);
    if (water(x - 1, y)) ctx.fillRect(px, py, 4, T);
    if (water(x + 1, y)) ctx.fillRect(px + T - 4, py, 4, T);
    if (field[i]) {
      const g = field[i] / 100;
      ctx.fillStyle = '#8f6a3d'; ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
      ctx.strokeStyle = '#7a5830'; ctx.lineWidth = 1; ctx.beginPath();
      for (let k = 0; k < 4; k++) { ctx.moveTo(px + 3, py + 6.5 + k * 7); ctx.lineTo(px + T - 3, py + 6.5 + k * 7); } ctx.stroke();
      if (g > 0.08) {
        ctx.strokeStyle = g >= 1 ? '#f0c53a' : g > 0.6 ? '#b9c94a' : '#6fb04a'; ctx.lineWidth = 1.6; ctx.beginPath();
        const hgt = 2 + g * 5;
        for (let k = 0; k < 4; k++) for (let m = 0; m < 6; m++) { const fx = px + 5 + m * 4.5, fy = py + 7 + k * 7; ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - hgt); }
        ctx.stroke();
      }
    }
  }
  // drogi
  const link = (x, y) => inMap(x, y) && (road[idx(x, y)] || bld[idx(x, y)]);
  for (const pass of [0, 1]) {
    ctx.fillStyle = pass ? '#d3b27a' : '#9c7d4c';
    const w = pass ? 12 : 15;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!road[idx(x, y)]) continue;
      const cx = x * T + T / 2, cy = y * T + T / 2;
      if (terrain[idx(x, y)] === 1) {   // most
        if (pass) continue;
        const horiz = link(x - 1, y) || link(x + 1, y), px = x * T, py = y * T;
        ctx.save(); ctx.fillStyle = '#b08a55';
        if (horiz) ctx.fillRect(px - 0.5, py + 6, T + 1, T - 12); else ctx.fillRect(px + 6, py - 0.5, T - 12, T + 1);
        ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 1; ctx.beginPath();
        for (let k = 4; k < T; k += 8) { if (horiz) { ctx.moveTo(px + k, py + 6); ctx.lineTo(px + k, py + T - 6); } else { ctx.moveTo(px + 6, py + k); ctx.lineTo(px + T - 6, py + k); } }
        ctx.stroke();
        ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 2.2; ctx.beginPath();
        if (horiz) { ctx.moveTo(px, py + 6); ctx.lineTo(px + T, py + 6); ctx.moveTo(px, py + T - 6); ctx.lineTo(px + T, py + T - 6); }
        else { ctx.moveTo(px + 6, py); ctx.lineTo(px + 6, py + T); ctx.moveTo(px + T - 6, py); ctx.lineTo(px + T - 6, py + T); }
        ctx.stroke(); ctx.restore(); ctx.fillStyle = '#9c7d4c';
        continue;
      }
      ctx.beginPath(); ctx.arc(cx, cy, w / 2, 0, 6.2832); ctx.fill();
      if (link(x + 1, y)) ctx.fillRect(cx, cy - w / 2, T / 2 + 0.5, w);
      if (link(x - 1, y)) ctx.fillRect(cx - T / 2 - 0.5, cy - w / 2, T / 2 + 0.5, w);
      if (link(x, y + 1)) ctx.fillRect(cx - w / 2, cy, w, T / 2 + 0.5);
      if (link(x, y - 1)) ctx.fillRect(cx - w / 2, cy - T / 2 - 0.5, w, T / 2 + 0.5);
    }
  }
  // zaznaczenia pod obiektami
  const sel = ui.selected && getB(state, ui.selected);
  if (sel) {
    const cx = sel.x * T + T / 2, cy = sel.y * T + T / 2, r = B[sel.type].radius, sw = sel.w || 1, sh = sel.h || 1;
    if (r) { ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cy, (r + 0.5) * T, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(sel.x * T + 1, (sel.y - sh + 1) * T + 1, sw * T - 2, sh * T - 2);
  }
  if (ui.anchor >= 0) {
    const ax = (ui.anchor % W) * T + T / 2, ay = ((ui.anchor / W) | 0) * T + T / 2;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ax, ay, 9 + Math.sin(t * 5) * 2, 0, 6.2832); ctx.stroke();
  }
  if (ui.plan) {
    ctx.fillStyle = 'rgba(255,240,190,.75)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    for (const i of ui.plan) { ctx.beginPath(); ctx.arc((i % W) * T + T / 2, ((i / W) | 0) * T + T / 2, 7, 0, 6.2832); ctx.fill(); ctx.stroke(); }
  }
  // sarny na polanach przy lesie
  const fx = [];
  for (let k = 0; k < Math.ceil(W * H / 70); k++) {
    const life = 55, tt = state.time + k * 17.3, ep = Math.floor(tt / life), p = (tt % life) / life;
    const x = 2 + Math.floor(hash2(k, ep, 5) * (W - 4)), y = 2 + Math.floor(hash2(k, ep, 6) * (H - 4)), i = idx(x, y);
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    if (terrain[i] !== 0 || tree[i] || rock[i] || road[i] || field[i] || bld[i] || state.ore[i] || state.gold[i]) continue;
    if (!(tree[i - 1] || tree[i + 1] || tree[i - W] || tree[i + W])) continue;
    let nearB = false; for (const b of state.buildings) if (Math.abs(b.x - x) < 4 && Math.abs(b.y - y) < 4) { nearB = true; break; }
    if (nearB) continue;
    const sw = Math.sin(p * 6.2832 * 2);
    drawDeer(ctx, (x + 0.5 + sw * 0.25) * T, (y + 0.55) * T, Math.cos(p * 6.2832 * 2) >= 0 ? 1 : -1, t, Math.min(1, p * 12, (1 - p) * 12));
  }
  // obiekty rzędami (dalsze najpierw)
  const rows = new Map();
  for (const s of state.settlers) {
    if (s.inside) continue;
    const r = Math.floor(s.y);
    if (r < y0 - 1 || r > y1) continue;
    if (!rows.has(r)) rows.set(r, []);
    rows.get(r).push(s);
  }
  const marks = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = idx(x, y);
      if (tree[i]) drawTree(ctx, x, y, hash2(x, y, 9), tree[i] > 1, se);
      else if (rock[i]) drawRock(ctx, x, y, rock[i]);
      else if (state.ore[i]) drawOre(ctx, x, y, state.ore[i]);
      else if (state.gold[i]) drawOre(ctx, x, y, state.gold[i], true);
      else if (bld[i]) {
        const b = getB(state, bld[i]);
        if (!b || b.x !== x || b.y !== y) continue;   // rysujemy raz, od kotwicy
        const sc = scaleOf(b.type, b.w, b.h), cx = (x + (b.w || 1) / 2) * T, by = y * T + T - 4;
        if (b.built) drawBuilding(ctx, b.type, cx, by, T * sc, t, b.type === 'port' ? (b.trip ? 0 : 1) : b.lvl || 1); else drawSite(ctx, b, cx, by);
        if (b.built) fx.push([b, cx, by, sc]);
        if (b.lvl >= 2 && b.type !== 'castle') for (let n = 0; n < b.lvl - 1; n++) {
          ctx.fillStyle = '#f2c230'; ctx.strokeStyle = OUT; ctx.lineWidth = 0.8; ctx.beginPath();
          for (let k = 0; k < 10; k++) { const a = -1.5708 + k * 0.6283, r = k % 2 ? 2 : 4.5; ctx.lineTo(cx + 11 * sc - n * 9 + Math.cos(a) * r, by - 25 * sc + Math.sin(a) * r); }
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        if (b.upg) {
          let need = 0, got = 0;
          const uc = upgCostOf(b) || {};
          for (const g in uc) { need += uc[g]; got += Math.min(uc[g], b.del[g] || 0); }
          ctx.fillStyle = 'rgba(59,42,22,.75)'; ctx.fillRect(cx - 12, by - 33 * sc, 24, 4);
          ctx.fillStyle = '#7fd36a'; ctx.fillRect(cx - 11, by - 32 * sc, 22 * ((need ? got / need : 1) * 0.5 + b.prog * 0.5), 2);
        }
        const tr = troubleOf(state, b);
        if (tr) marks.push([cx, by - 36 * sc, tr[0], tr[1]]);
      }
    }
    const list = rows.get(y);
    if (list) for (const s of list) drawSettler(ctx, state, s, t);
    for (const r of state.raiders) if (Math.floor(r.y) === y && r.wait <= 0) drawRaider(ctx, state, r, t);
  }
  // dym z kominów
  for (const [b, cx, by, sc] of fx) {
    const sm = SMOKE[b.type];
    if (!sm || (B[b.type].worker && (!b.worker || b.paused))) continue;
    for (let k = 0; k < 3; k++) {
      const p = ((t * 0.35 + k / 3 + b.id * 0.37) % 1);
      ell(ctx, cx + sm[0] * sc + Math.sin(p * 5 + b.id) * 2 + p * 4, by + sm[1] * sc - p * 16, 2 + p * 3.5, 2 + p * 3, `rgba(245,245,245,${0.5 * (1 - p)})`);
    }
  }
  // ptaki
  for (let k = 0; k < (se === 3 ? 1 : 4); k++) {
    const span = W * T + 300, bx = ((t * (24 + k * 5) + k * 371) % span) - 150, byy = hash2(k, 3, 8) * H * T + Math.sin(t * 0.6 + k) * 24;
    const f = Math.sin(t * 9 + k) * 3;
    ell(ctx, bx + 10, byy + 26, 3, 1.2, 'rgba(0,0,0,.15)');
    ctx.strokeStyle = '#2b2b33'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx - 5, byy - 2 + f); ctx.lineTo(bx, byy); ctx.lineTo(bx + 5, byy - 2 + f); ctx.stroke();
  }
  // noc: granatowa zasłona i światła w oknach
  const night = ui.night === false ? 0 : nightOf(state.time);
  if (night > 0) {
    ctx.fillStyle = `rgba(14,22,60,${0.42 * night})`;
    ctx.fillRect(cam.x - vw / z, cam.y - vh / z, 2 * vw / z, 2 * vh / z);
    for (const [b, cx, by] of fx) {
      if (B[b.type].charm || B[b.type].port) continue;
      const g = ctx.createRadialGradient(cx, by - 6, 1, cx, by - 6, 20);
      g.addColorStop(0, `rgba(255,214,120,${0.55 * night})`); g.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = g; ctx.fillRect(cx - 20, by - 26, 40, 40);
      ctx.fillStyle = `rgba(255,236,170,${night})`; ctx.fillRect(cx + 2, by - 9, 3.5, 3.5);
    }
  }
  if (ui.ghost) {
    const g = ui.ghost, cx = g.x * T + T / 2, cy = g.y * T + T / 2, r = B[g.type].radius, [gw, gh] = g.size || sizeOf(g.type);
    if (r) {   // zasięgi stojących już budynków tego typu, żeby się nie dublowały
      ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
      for (const o of state.buildings) if (o.type === g.type && o.id !== ui.moving) { ctx.beginPath(); ctx.arc(o.x * T + T / 2, o.y * T + T / 2, (r + 0.5) * T, 0, 6.2832); ctx.fill(); ctx.stroke(); }
    }
    if (r) { ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cy, (r + 0.5) * T, 0, 6.2832); ctx.fill(); ctx.stroke(); ctx.setLineDash([]); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(g.x * T + 1, (g.y - gh + 1) * T + 1, gw * T - 2, gh * T - 2);
    ctx.globalAlpha = 0.6 + Math.sin(t * 5) * 0.15; drawBuilding(ctx, g.type, (g.x + gw / 2) * T, g.y * T + T - 4, T * scaleOf(g.type, gw, gh), t); ctx.globalAlpha = 1;
  }
  // dymki nad budynkami: czego brakuje (przekreślone), na co czeka (pomarańczowa obwódka), czego ma pełno (zielona)
  for (const [mx, my, good, kind] of marks) {
    const yy = my + Math.sin(t * 4) * 1.5, col = kind === 'miss' ? '#d9534f' : kind === 'want' ? '#e0a020' : '#3f8f4a';
    ell(ctx, mx, yy, 8.5, 8.5, '#fffaf0'); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.stroke();
    poly(ctx, [mx - 3, yy + 8, mx + 3, yy + 8, mx, yy + 12], col);
    drawGood(ctx, good, mx, yy, 11);
    if (kind === 'miss') { ctx.strokeStyle = '#d9534f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mx - 6, yy + 6); ctx.lineTo(mx + 6, yy - 6); ctx.stroke(); }
  }
  ctx.restore();
}
