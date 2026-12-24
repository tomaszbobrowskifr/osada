import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, tick, place, canPlace, placeRoad, removeAt, serialize, deserialize, hqOf, housingOf, idx, W, H, findPath } from '../js/sim.js';

const DT = 1 / 30;
const run = (s, seconds, ev = []) => { for (let i = 0; i < seconds * 30; i++) tick(s, DT, ev); return ev; };
function near(s, x, y) {
  for (let r = 0; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (canPlace(s, 'house', x + dx, y + dy).ok) return [x + dx, y + dy];
  throw new Error('brak miejsca');
}
function setup(seed = 12345) {
  const s = newGame(seed), cx = W >> 1, cy = H >> 1;
  const put = (t, x, y) => place(s, t, ...near(s, x, y));
  return { s, cx, cy, put };
}

test('nowa gra: magazyn, zapasy i pięciu osadników', () => {
  const { s } = setup();
  assert.equal(hqOf(s).type, 'hq');
  assert.equal(s.settlers.length, 5);
  assert.equal(hqOf(s).out.plank, 24);
  assert.equal(housingOf(s), 5);
});

test('osada rozwija się: budynki powstają, towary krążą, ludność rośnie', () => {
  const { s, cx, cy, put } = setup();
  const wc = put('woodcutter', cx - 4, cy - 1);
  const sm = put('sawmill', cx - 2, cy + 2);
  const q = put('quarry', cx + 4, cy + 2);
  const f = put('farm', cx, cy + 5);
  const h = put('house', cx + 2, cy - 2);
  put('forester', cx - 5, cy + 2);
  assert.ok(placeRoad(s, idx(cx - 1, cy), idx(cx - 3, cy)) > 0);
  const ev = run(s, 900);
  for (const b of [wc, sm, q, f, h]) assert.ok(b.built, b.type + ' zbudowany');
  assert.ok(s.settlers.length > 5, 'przybyli nowi osadnicy: ' + s.settlers.length);
  assert.ok(s.settlers.length <= housingOf(s));
  const o = hqOf(s).out;
  assert.ok(o.stone > 12 - 6, 'kamień wydobywany: ' + o.stone);
  assert.ok(o.plank + o.log > 24 - 15, 'drewno produkowane: ' + JSON.stringify(o));
  assert.ok(s.field.some(v => v > 0), 'farma założyła pola');
  assert.ok(ev.some(e => e.k === 'goal'), 'cele zaliczane');
  assert.ok(s.goal >= 6, 'cel: ' + s.goal);
  for (const st of s.settlers) assert.ok(Number.isFinite(st.x) && Number.isFinite(st.y));
  for (const b of s.buildings) for (const k of ['out', 'res', 'inc', 'inp'])
    for (const g in b[k]) assert.ok(b[k][g] >= 0, `${b.type}.${k}.${g}=${b[k][g]}`);
});

test('zapis i wczytanie dają identyczny dalszy przebieg', () => {
  const { s, cx, cy, put } = setup(777);
  put('woodcutter', cx - 4, cy); put('sawmill', cx + 2, cy + 2);
  run(s, 120);
  const copy = deserialize(serialize(s));
  run(s, 120); run(copy, 120);
  assert.equal(serialize(copy), serialize(s));
});

test('wyburzenie w trakcie pracy niczego nie psuje', () => {
  const { s, cx, cy, put } = setup(42);
  const wc = put('woodcutter', cx - 4, cy), sm = put('sawmill', cx + 2, cy + 2), h = put('house', cx, cy - 3);
  run(s, 25);
  assert.equal(removeAt(s, h.x, h.y), 'building');
  run(s, 60);
  assert.equal(removeAt(s, wc.x, wc.y), 'building');
  assert.equal(removeAt(s, sm.x, sm.y), 'building');
  assert.equal(removeAt(s, hqOf(s).x, hqOf(s).y), null);
  run(s, 120);
  assert.equal(s.buildings.length, 1);
  assert.ok(s.settlers.every(st => !st.bid && !st.carry));
  const total = Object.values(hqOf(s).res).reduce((a, b) => a + b, 0);
  assert.equal(total, 0, 'brak wiszących rezerwacji');
});

test('nie da się budować na wodzie, skale ani zajętym polu', () => {
  const { s, cx, cy } = setup();
  assert.equal(canPlace(s, 'house', 0, 0).ok, false);
  assert.equal(canPlace(s, 'house', cx, cy).ok, false);
  const rock = s.rock.findIndex(v => v > 0);
  assert.equal(canPlace(s, 'house', rock % W, (rock / W) | 0).ok, false);
  assert.equal(placeRoad(s, idx(cx + 1, cy), 0), -1);
});

test('różne mapy są grywalne (las i skały w zasięgu magazynu)', () => {
  for (const seed of [1, 2, 3, 99, 2024, 555555]) {
    const s = newGame(seed), hq = hqOf(s), home = idx(hq.x, hq.y);
    const closest = (arr) => {
      let n = 0;
      for (let i = 0; i < W * H; i++) if (arr[i] && s._reach[i] && Math.hypot(i % W - hq.x, ((i / W) | 0) - hq.y) < 12 && findPath(s, home, i)) n++;
      return n;
    };
    assert.ok(closest(s.tree) >= 15, 'drzewa, seed ' + seed);
    assert.ok(closest(s.rock) >= 5, 'skały, seed ' + seed);
    assert.ok(s._reach.reduce((a, b) => a + b, 0) > W * H * 0.4, 'dość lądu, seed ' + seed);
  }
});
