import test from 'node:test';
import assert from 'node:assert/strict';
import { setPaused, startUpgrade, stock, trade, canTrade, MAP_SIZES, seasonOf, canFillOrder, fillOrder, planRoad, tilesOf, tooIdle, SCENARIOS, moveBuilding, canMove, prodRate, research, canResearch, canUpgrade, startRaid, setPeace, EVENTS, canAcceptEvent, resolveEvent, canSendTrip, sendTrip, bridgeCost, charmOf, newGame, tick, place, canPlace, GOALS, placeRoad, removeAt, serialize, deserialize, hqOf, housingOf, idx, W, H, findPath } from '../js/sim.js';

const DT = 1 / 30;
const run = (s, seconds, ev = []) => { for (let i = 0; i < seconds * 30; i++) tick(s, DT, ev); return ev; };
function near(s, x, y, type = 'house') {
  for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
    if (canPlace(s, type, x + dx, y + dy).ok) return [x + dx, y + dy];
  throw new Error('brak miejsca');
}
function setup(seed = 12345) {
  const s = newGame(seed), cx = W >> 1, cy = H >> 1;
  const put = (t, x, y) => place(s, t, ...near(s, x, y, t));
  return { s, cx, cy, put };
}

test('nowa gra: magazyn, zapasy i pięciu osadników', () => {
  const { s } = setup();
  assert.equal(hqOf(s).type, 'hq');
  assert.equal(s.settlers.length, 5);
  assert.equal(hqOf(s).out.plank, 24);
  assert.equal(hqOf(s).out.food, 30);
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
  const fi = put('fisher', cx + 2, cy - 5), mi = put('mill', cx - 2, cy + 5), ba = put('bakery', cx + 3, cy + 5);
  put('house', cx + 3, cy - 3); put('house', cx - 2, cy - 3);
  assert.ok(placeRoad(s, idx(cx - 1, cy), idx(cx - 3, cy)) > 0);
  const ev = run(s, 1500);
  assert.ok(placeRoad(s, idx(cx, cy + 1), idx(cx, cy + 3)) >= 0);
  for (const b of [wc, sm, q, f, h, fi, mi, ba]) assert.ok(b.built, b.type + ' zbudowany');
  assert.ok(s.settlers.length > 5, 'przybyli nowi osadnicy: ' + s.settlers.length);
  assert.ok(s.settlers.length <= housingOf(s));
  const o = hqOf(s).out;
  assert.ok(o.stone > 12 - 6, 'kamień wydobywany: ' + o.stone);
  assert.ok(o.plank + o.log > 24 - 15, 'drewno produkowane: ' + JSON.stringify(o));
  assert.ok(s.field.some(v => v > 0), 'farma założyła pola');
  assert.ok(ev.some(e => e.k === 'goal'), 'cele zaliczane');
  assert.ok(s.eaten === undefined && o.food > 0 && !s.hungry, 'żywności nie brakuje: ' + JSON.stringify(o));
  assert.ok(ba.st !== 'nores' && (o.flour || 0) + (o.grain || 0) >= 0);
  assert.ok(s.goal >= 10, 'cel: ' + s.goal);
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

test('rybak łowi, a zboże przechodzi przez młyn do piekarni', () => {
  const { s, cx, cy, put } = setup(31337);
  const fi = put('fisher', cx + 2, cy - 5), fa = put('farm', cx, cy + 4), mi = put('mill', cx - 3, cy + 3), ba = put('bakery', cx + 3, cy + 3);
  put('house', cx - 2, cy - 2);
  let fished = false, flour = false, bread = false;
  for (let i = 0; i < 900; i++) {
    run(s, 1);
    if ((fi.out.food || 0) > 0) fished = true;
    if ((mi.out.flour || 0) > 0) flour = true;
    if ((ba.out.food || 0) > 0) bread = true;
  }
  assert.ok(fi.built && fa.built && mi.built && ba.built);
  assert.ok(fished, 'rybak złowił ryby');
  assert.ok(flour, 'młyn zmielił mąkę');
  assert.ok(bread, 'piekarnia upiekła chleb');
  assert.equal(fa.out.food || 0, 0, 'farma daje zboże, nie gotową żywność');
});

test('wstrzymanie budynku zwalnia pracownika, wznowienie go przywraca', () => {
  const { s, cx, cy, put } = setup(9);
  const wc = put('woodcutter', cx - 4, cy);
  run(s, 60);
  assert.ok(wc.worker, 'drwal ma pracownika');
  setPaused(s, wc, true);
  run(s, 30);
  assert.equal(wc.worker, 0);
  assert.ok(s.settlers.every(st => !st.bid));
  setPaused(s, wc, false);
  run(s, 30);
  assert.ok(wc.worker);
});

test('cele: zaliczone zostają na zawsze, a stary zapis nie traci dawno zrobionych', () => {
  const { s, cx, cy, put } = setup(77);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 100, stone: 100, food: 500 });
  const wc = put('woodcutter', cx + 2, cy + 2); put('sawmill', cx - 2, cy + 2); put('house', cx, cy + 3);
  run(s, 120);
  assert.ok(s.done['Postaw chatę drwala'] && s.done['Postaw dom'] && !s.done['Postaw kamieniołom']);
  assert.equal(GOALS[s.goal].t, 'Postaw kamieniołom');
  removeAt(s, wc.x, wc.y);
  run(s, 5);
  assert.ok(s.done['Postaw chatę drwala'], 'wyburzenie nie cofa celu');
  assert.equal(deserialize(serialize(s)).goal, s.goal);
  // stary zapis: tylko numer celu, wyzerowany po zmianie listy, a drwala już nie ma
  const raw = JSON.parse(serialize(s));
  delete raw.done; delete raw.gv; raw.goal = 0;
  const old = deserialize(JSON.stringify(raw));
  assert.ok(old.done['Postaw chatę drwala'] && old.done['Postaw tartak'] && old.done['Postaw dom'], 'wcześniejsze cele uznane za zrobione');
  assert.ok(!old.done['Postaw przystań i wyślij wyprawę'] && !old.done['Zbuduj zamek']);
  assert.equal(GOALS[old.goal].t, 'Postaw chatę rybaka nad wodą');
  // cel spełniony poza kolejnością też się zalicza
  put('castle', cx - 3, cy - 3); Object.assign(hq.out, { plank: 100, stone: 100, coin: 10 });
  run(s, 200);
  assert.ok(s.done['Zbuduj zamek']);
});

test('wydanie wszystkich desek przed tartakiem nie blokuje gry', () => {
  const { s, cx, cy, put } = setup(2025);
  hqOf(s).out.plank = 0;
  const wc = put('woodcutter', cx - 4, cy), sm = put('sawmill', cx + 2, cy + 2);
  run(s, 400);
  assert.ok(wc.built && sm.built, 'drwal i tartak powstały mimo braku desek');
  run(s, 200);
  assert.ok(hqOf(s).out.plank > 0, 'deski znów są produkowane');
});

test('przy małej ludności drwal i tartak przejmują pracowników od mniej ważnych budynków', () => {
  const { s, cx, cy, put } = setup(808);
  hqOf(s).out.plank = 40; hqOf(s).out.stone = 40;
  put('mill', cx - 2, cy + 2); put('bakery', cx + 2, cy + 2); put('farm', cx, cy + 5); put('forester', cx + 3, cy - 2);
  run(s, 200);
  const wc = put('woodcutter', cx - 4, cy), sm = put('sawmill', cx - 3, cy - 3);
  run(s, 300);
  assert.equal(s.settlers.length, 5);
  assert.ok(wc.worker && sm.worker, 'drwal i tartak mają pracowników');
  const ids = s.buildings.map(b => b.worker).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, 'nikt nie pracuje w dwóch miejscach');
  for (const b of s.buildings) if (b.worker) assert.equal(s.settlers.find(x => x.id === b.worker).bid, b.id);
});

test('ruda → narzędzia → ulepszenie budynku i domu', () => {
  const { s, cx, cy, put } = setup(606);
  const hq = hqOf(s);
  hq.out.plank = 60; hq.out.stone = 60; hq.out.food = 200;
  const mine = put('mine', cx - 3, cy + 6), sm = put('smithy', cx - 1, cy + 3), wc = put('woodcutter', cx - 5, cy), h = put('house', cx + 2, cy - 2);
  run(s, 500);
  assert.ok(mine.built && sm.built, 'kopalnia i kuźnia stoją');
  assert.ok(stock(s, 'tool') + (sm.out.tool || 0) >= 4, 'są narzędzia: ' + stock(s, 'tool'));
  const before = housingOf(s);
  assert.ok(startUpgrade(s, wc) && startUpgrade(s, h));
  assert.equal(startUpgrade(s, wc), false, 'nie da się zlecić dwa razy');
  assert.equal(startUpgrade(s, hq), false);
  run(s, 200);
  assert.equal(wc.lvl, 2); assert.equal(h.lvl, 2);
  assert.ok(!wc.upg && !h.upg);
  assert.equal(housingOf(s), before + 3);
  assert.ok(wc.worker, 'ulepszony drwal dalej pracuje');
});

test('skład przyjmuje towary, a zapasy liczą się łącznie', () => {
  const { s, cx, cy, put } = setup(707);
  hqOf(s).out.plank = 40; hqOf(s).out.stone = 40;
  const st = put('store', cx - 7, cy + 1), wc = put('woodcutter', cx - 8, cy - 1);
  run(s, 400);
  assert.ok(st.built && wc.built);
  assert.ok((st.out.log || 0) > 0, 'pnie trafiają do bliższego składu: ' + JSON.stringify(st.out));
  assert.equal(stock(s, 'log'), (st.out.log || 0) + (hqOf(s).out.log || 0));
  hqOf(s).out.food = 0; st.out.food = 50; s.hungry = false;
  run(s, 120);
  assert.ok(st.out.food < 50 && !s.hungry, 'osadnicy jedzą także ze składu');
});

test('stary zapis bez rudy dostaje złoża na wolnej trawie', () => {
  const { s, cx, cy, put } = setup(11);
  put('house', cx + 2, cy + 2);
  const raw = JSON.parse(serialize(s));
  delete raw.ore;
  const old = deserialize(JSON.stringify(raw));
  const n = old.ore.filter(v => v > 0).length;
  assert.ok(n >= 3, 'złoża: ' + n);
  for (let i = 0; i < old.ore.length; i++) if (old.ore[i]) assert.ok(!old.bld[i] && !old.road[i] && !old.tree[i] && !old.rock[i] && old.terrain[i] === 0 && old._reach[i]);
  run(old, 10);
});

test('targ wymienia 4 sztuki za 1, narzędzie za 10, a bez targu nie ma handlu', () => {
  const { s, cx, cy, put } = setup(321);
  const hq = hqOf(s); hq.out.stone = 30; hq.out.plank = 20;
  assert.equal(canTrade(s, 'stone', 'food'), false);
  const m = put('market', cx + 2, cy + 2);
  run(s, 120);
  assert.ok(m.built);
  const stone = stock(s, 'stone'), food = stock(s, 'food');
  assert.ok(trade(s, 'stone', 'food'));
  assert.equal(stock(s, 'stone'), stone - 4); assert.equal(stock(s, 'food'), food + 1);
  assert.ok(trade(s, 'stone', 'tool'));
  assert.equal(stock(s, 'stone'), stone - 14); assert.equal(stock(s, 'tool'), 1);
  assert.equal(trade(s, 'tool', 'food'), false);
  assert.equal(trade(s, 'stone', 'stone'), false);
  assert.equal(trade(s, 'ore', 'food'), false, 'nie ma czym płacić');
});

test('zamek: jeden na osadę, cztery etapy, każdy daje miejsca', () => {
  const { s, cx, cy, put } = setup(999);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 300, stone: 400, tool: 40, food: 500, coin: 60 });
  const c = put('castle', cx + 3, cy - 3);
  assert.equal(canPlace(s, 'castle', cx - 3, cy + 3).ok, false);
  run(s, 400);
  assert.ok(c.built, 'zamek stoi');
  const h1 = housingOf(s);
  for (let lvl = 2; lvl <= 4; lvl++) {
    assert.ok(startUpgrade(s, c), 'etap ' + lvl);
    run(s, 900);
    assert.equal(c.lvl, lvl);
    assert.equal(housingOf(s), h1 + 4 * (lvl - 1));
  }
  assert.equal(startUpgrade(s, c), false, 'po czwartym etapie koniec');
  run(s, 5);
  assert.equal(s.goal >= 0, true);
});

test('większe mapy: nowa gra, zapis i wczytanie zachowują rozmiar', () => {
  for (const size of MAP_SIZES) {
    const s = newGame(4321, size);
    assert.equal(s.terrain.length, size * size);
    assert.equal(hqOf(s).x, size >> 1);
    place(s, 'woodcutter', hqOf(s).x - 4, hqOf(s).y);
    run(s, 60);
    const copy = deserialize(serialize(s));
    assert.equal(copy.w, size);
    run(s, 30); run(copy, 30);
    assert.equal(serialize(copy), serialize(s));
  }
  newGame(1, 48);
});

test('nowe łańcuchy: mięso, piwo z karczmą, złoto i monety', () => {
  const { s, cx, cy, put } = setup(1212);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 200, stone: 200, tool: 10, food: 800, grain: 60 });
  for (let i = 0; i < 5; i++) put('house', cx + 3 + i, cy - 3);
  const ra = put('ranch', cx - 2, cy + 2), bu = put('butcher', cx + 2, cy + 2), br = put('brewery', cx - 2, cy + 4), ta = put('tavern', cx + 2, cy + 4);
  const gm = put('goldmine', cx + 5, cy + 7), mi = put('mint', cx + 3, cy + 6);
  let meat = false, cheer = false;
  for (let i = 0; i < 900; i++) { run(s, 1); if ((bu.out.food || 0) > 0) meat = true; if (s.cheer > s.time) cheer = true; }
  for (const b of [ra, bu, br, ta, gm, mi]) assert.ok(b.built, b.type);
  assert.ok(meat, 'rzeźnia dała żywność');
  assert.ok(cheer, 'karczma z piwem cieszy osadników');
  assert.ok(stock(s, 'coin') + (mi.out.coin || 0) > 0, 'mennica wybiła monety');
  assert.equal(ta.out.null, undefined);
  put('market', cx - 4, cy - 3); hq.out.coin = 5;
  run(s, 200);
  const tools = stock(s, 'tool');
  assert.ok(trade(s, 'coin', 'stone')); assert.ok(trade(s, 'coin', 'tool'));
  assert.equal(stock(s, 'tool'), tools + 1);
});

test('stary zapis bez złota dostaje złoża, a ruda zostaje nietknięta', () => {
  const { s } = setup(11);
  const raw = JSON.parse(serialize(s));
  delete raw.gold;
  const ore = raw.ore.slice();
  const old = deserialize(JSON.stringify(raw));
  assert.deepEqual(old.ore, ore);
  assert.ok(old.gold.filter(v => v > 0).length >= 3);
  for (let i = 0; i < old.gold.length; i++) if (old.gold[i]) assert.ok(!old.ore[i] && !old.bld[i] && !old.tree[i] && !old.rock[i] && old.terrain[i] === 0);
  run(old, 10);
});

test('pory roku: zimą pola nie rosną, po zimie wraca wiosna', () => {
  const { s } = setup(2);
  assert.equal(seasonOf(s), 0);
  const i = s.field.length - 1 - s.terrain.slice().reverse().findIndex((v, k) => v === 0 && s._reach[s.terrain.length - 1 - k] && !s.tree[s.terrain.length - 1 - k] && !s.rock[s.terrain.length - 1 - k]);
  const ev = run(s, 451);
  assert.equal(seasonOf(s), 3);
  assert.ok(ev.some(e => e.k === 'winterSoon') && ev.filter(e => e.k === 'season').length === 3);
  s.field[i] = 10;
  run(s, 60);
  assert.equal(s.field[i], 10, 'zimą pole stoi');
  run(s, 120);
  assert.equal(seasonOf(s), 0);
  assert.ok(s.field[i] > 10, 'wiosną pole rośnie');
});

test('zlecenia kupców: pojawiają się przy targu, płacą monetami, wygasają bez kary', () => {
  const { s, cx, cy, put } = setup(4);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 100, stone: 100, food: 900, log: 100, grain: 100 });
  run(s, 100);
  assert.equal(s.order, undefined, 'bez targu nie ma zleceń');
  put('market', cx + 2, cy + 2);
  const ev = run(s, 200);
  assert.ok(s.order && ev.some(e => e.k === 'order'), 'jest zlecenie');
  const { g, n, coin } = s.order;
  assert.ok(n >= 3 && coin >= 1);
  hq.out[g] = 0;
  assert.equal(canFillOrder(s), false); assert.equal(fillOrder(s), false);
  hq.out[g] = n + 5;
  assert.ok(fillOrder(s));
  assert.equal(hq.out[g], 5); assert.equal(stock(s, 'coin'), coin); assert.equal(s.ordersDone, 1); assert.equal(s.order, null);
  const ev2 = run(s, 600);
  assert.ok(ev2.some(e => e.k === 'order') && ev2.some(e => e.k === 'orderGone'), 'nowe zlecenie przyszło i wygasło');
  assert.equal(stock(s, 'coin'), coin);
});

test('most: droga przez wodę kosztuje deski, otwiera drugi brzeg i nie da się go zburzyć, gdy jest jedynym dojściem', () => {
  const { s } = setup(5);
  // szukamy lądu, do którego osadnicy nie dochodzą, i najbliższego mu pola osiągalnego
  let far = -1, nearI = -1, best = 1e9;
  for (let i = 0; i < s.terrain.length && far < 0; i++) {
    const x = i % W, y = (i / W) | 0;
    if (s.terrain[i] !== 0 || s._reach[i] || s.rock[i] || s.ore[i] || s.gold[i]) continue;
    for (let j = 0; j < s.terrain.length; j++) {
      if (!s._reach[j] || s.terrain[j] !== 0 || s.rock[j] || s.ore[j] || s.gold[j] || s.bld[j]) continue;
      const d = Math.abs((j % W) - x) + Math.abs(((j / W) | 0) - y);
      if (d < best) { best = d; nearI = j; }
    }
    if (best < 12) far = i; else best = 1e9;
  }
  assert.ok(far >= 0, 'mapa ma niedostępny ląd blisko brzegu');
  assert.equal(findPath(s, nearI, far), null);
  const plan = planRoad(s, nearI, far), cost = bridgeCost(s, plan);
  assert.ok(plan && cost >= 2);
  const hq = hqOf(s);
  hq.out.plank = cost - 1;
  assert.equal(placeRoad(s, nearI, far), -2);
  hq.out.plank = cost + 3;
  assert.ok(placeRoad(s, nearI, far) > 0);
  assert.equal(hq.out.plank, 3);
  assert.ok(s._reach[far] && findPath(s, nearI, far));
  const bridge = plan.find(i => s.terrain[i] === 1);
  assert.equal(removeAt(s, bridge % W, (bridge / W) | 0), 'bridge');
  assert.ok(!s._reach[far]);
  hq.out.plank = 50; placeRoad(s, nearI, far);
  const b = place(s, 'garden', far % W, (far / W) | 0);
  assert.ok(b);
  const bridge2 = s.terrain.findIndex((v, i) => v === 1 && s.road[i]);
  assert.equal(removeAt(s, bridge2 % W, (bridge2 / W) | 0), 'needed');
  assert.equal(s.road[bridge2], 1);
  const back = deserialize(serialize(s));
  assert.ok(back._reach[far]);
  run(s, 120);
  assert.ok(b.built, 'osadnicy przeszli przez most i zbudowali');
});

test('ozdoby dodają uroku, a urok przyspiesza przybywanie osadników', () => {
  const grow = (decor) => {
    const { s, cx, cy, put } = setup(9);
    const hq = hqOf(s); Object.assign(hq.out, { plank: 100, stone: 100, food: 900, coin: 10 });
    for (let i = 0; i < 4; i++) put('house', cx - 3 + i * 2, cy - 3);
    if (decor) { put('well', cx - 2, cy + 2); put('garden', cx, cy + 3); put('statue', cx + 2, cy + 2); put('garden', cx + 3, cy + 3); }
    run(s, 300);
    return [s.settlers.length, charmOf(s)];
  };
  const [p0, c0] = grow(false), [p1, c1] = grow(true);
  assert.equal(c0, 0); assert.equal(c1, 6);
  assert.ok(p1 > p0, `z ozdobami ${p1}, bez ${p0}`);
});

test('myśliwy poluje w gęstym lesie, także zimą', () => {
  const { s } = setup(21);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 50, food: 500 });
  for (let dy = -4; dy <= -1; dy++) for (let dx = 4; dx <= 8; dx++) { const i = idx(hq.x + dx, hq.y + dy); if (s.terrain[i] === 0 && !s.bld[i] && !s.rock[i] && !s.ore[i] && !s.gold[i]) s.tree[i] = 1; }
  const [x, y] = near(s, hq.x + 3, hq.y);
  const h = place(s, 'hunter', x, y);
  s.time = 451;   // zima
  const f0 = stock(s, 'food');
  let got = 0;
  for (let i = 0; i < 150; i++) { run(s, 1); got = Math.max(got, h.out.food || 0); }
  assert.ok(h.built && got > 0, 'myśliwy przyniósł żywność');
});

test('przystań: tylko przy wodzie, wyprawa kosztuje i wraca z ładunkiem', () => {
  const { s } = setup(8);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 50, stone: 50, food: 500 });
  assert.equal(canPlace(s, 'port', hq.x + 1, hq.y + 1).ok, false);
  let spot = -1;
  for (let i = 0; i < s.terrain.length && spot < 0; i++) if (canPlace(s, 'port', i % W, (i / W) | 0).ok && Math.hypot((i % W) - hq.x, ((i / W) | 0) - hq.y) < 14) spot = i;
  const p = place(s, 'port', spot % W, (spot / W) | 0);
  assert.equal(canSendTrip(s, p), false);
  run(s, 150);
  assert.ok(p.built);
  const food = stock(s, 'food'), plank = stock(s, 'plank');
  assert.ok(sendTrip(s, p)); assert.equal(sendTrip(s, p), false);
  assert.ok(stock(s, 'plank') === plank - 4 && stock(s, 'food') === food - 10);
  const back = deserialize(serialize(s));
  assert.ok(back.buildings.find(b => b.type === 'port').trip > 0);
  const ev = run(s, 125);
  const e = ev.find(e => e.k === 'trip');
  assert.ok(e && e.n > 0 && !p.trip && s.trips === 1);
});

test('wydarzenia: pojawiają się, dają się przyjąć lub odrzucić i wygasają', () => {
  const { s, cx, cy, put } = setup(31);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 100, stone: 100, food: 5000, coin: 1 });
  put('house', cx + 2, cy + 2); put('house', cx - 2, cy + 2); put('house', cx, cy + 3);
  const seen = new Set(), luck = new Set();
  let expired = 0;
  for (let k = 0; k < 400 && (seen.size < 3 || !luck.size || !expired); k++) {
    const ev = run(s, 30);
    for (const e of ev) if (e.k === 'luck') luck.add(e.id);
    if (!s.event) continue;
    const id = s.event.id; seen.add(id);
    assert.ok(EVENTS[id]);
    if (s.settlers.length + 2 > housingOf(s)) s.settlers.length = Math.max(5, housingOf(s) - 3);   // zostaw miejsce dla wędrowców
    if (id === 'smith') { hq.out.coin = 1; assert.equal(canAcceptEvent(s), false); hq.out.coin = 3; const t = stock(s, 'tool'); assert.ok(resolveEvent(s, true)); assert.equal(stock(s, 'tool'), t + 2); assert.equal(stock(s, 'coin'), 0); hq.out.coin = 1; }
    else if (id === 'wanderers') { const p = s.settlers.length, f = stock(s, 'food'); assert.ok(resolveEvent(s, true)); assert.equal(s.settlers.length, p + 2); assert.equal(stock(s, 'food'), f - 8); }
    else if (id === 'feast') { assert.ok(resolveEvent(s, true)); assert.ok(s.cheer >= s.time + 179); }
    else if (seen.size % 2) { const st = stock(s, 'stone'); assert.ok(resolveEvent(s, false)); assert.equal(stock(s, 'stone'), st); }
    else { run(s, 160); assert.equal(s.event, null); expired++; }
    assert.equal(s.event, null);
  }
  assert.ok(seen.size >= 3 && luck.size >= 1, `wydarzenia: ${[...seen]}, szczęście: ${[...luck]}`);
  deserialize(serialize(s));
});

test('rabusie: kradną z magazynu, wieże ich przepędzają, tryb pokojowy ich wyłącza', () => {
  const sum = (s) => ['plank', 'stone', 'food'].reduce((a, g) => a + stock(s, g), 0);
  const raid = (towers) => {
    const { s, cx, cy, put } = setup(41);
    const hq = hqOf(s); Object.assign(hq.out, { plank: 200, stone: 200, food: 900 });
    if (towers) { put('tower', cx - 2, cy - 2); put('tower', cx + 2, cy + 2); put('tower', cx + 2, cy - 2); put('tower', cx - 2, cy + 2); run(s, 200); }
    s.peace = true;   // bez przypadkowych napadów w tle
    assert.ok(startRaid(s) >= 2);
    const back = deserialize(serialize(s)); assert.equal(back.raiders.length, s.raiders.length);
    const ev = run(s, 240), end = ev.find(e => e.k === 'raidEnd');
    assert.ok(end, 'napad się skończył'); assert.equal(s.raiders.length, 0);
    assert.ok(s.settlers.length >= 5 && s.buildings.length >= 1);
    return end;
  };
  const open = raid(false), guarded = raid(true);
  assert.ok(open.stolen >= 4, 'bez obrony coś ginie');
  assert.ok(guarded.beaten >= 1 && guarded.stolen < open.stolen, `z wieżami: ${JSON.stringify(guarded)}`);
  const sched = (peace) => {
    const { s } = setup(42);
    hqOf(s).out.food = 5000;
    while (s.settlers.length < 12) s.settlers.push({ ...s.settlers[0], id: s.nextId++, path: [], task: null });
    if (peace) setPeace(s, true);
    return run(s, 700);
  };
  const ev = sched(false);
  assert.ok(ev.some(e => e.k === 'raidSoon') && ev.some(e => e.k === 'raid'));
  assert.ok(!sched(true).some(e => e.k === 'raid' || e.k === 'raidSoon'));
});

test('szkoła daje wiedzę, wynalazki działają, architektura odblokowuje trzeci poziom', () => {
  const { s, cx, cy, put } = setup(51);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 300, stone: 300, food: 2000, tool: 30, coin: 10 });
  put('school', cx + 2, cy + 2);
  const h = put('house', cx - 2, cy + 2);
  assert.equal(canResearch(s, 'carts'), false);
  run(s, 240);
  assert.ok(s.know >= 8 && s.know <= 40, 'wiedza: ' + s.know);
  assert.ok(research(s, 'carts')); assert.equal(research(s, 'carts'), false);
  assert.ok(s.done['Postaw szkołę i odkryj wynalazek'] || (run(s, 2), s.done['Postaw szkołę i odkryj wynalazek']));
  assert.ok(startUpgrade(s, h)); run(s, 120);
  assert.equal(h.lvl, 2); assert.equal(canUpgrade(h, s), false, 'bez architektury nie ma poziomu 3');
  s.know = 20; assert.ok(research(s, 'arch'));
  const cap = housingOf(s);
  assert.ok(startUpgrade(s, h)); run(s, 150);
  assert.equal(h.lvl, 3); assert.equal(housingOf(s), cap + 3); assert.equal(canUpgrade(h, s), false);
  const back = deserialize(serialize(s));
  assert.ok(back.tech.arch && back.tech.carts);
  const old = JSON.parse(serialize(s)); delete old.tech; delete old.know;
  run(deserialize(JSON.stringify(old)), 5);
});

test('przenoszenie budynku zachowuje poziom i zapasy, a praca rusza w nowym miejscu', () => {
  const { s, cx, cy, put } = setup(61);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 100, stone: 100, food: 900, tool: 9 });
  const wc = put('woodcutter', cx + 2, cy + 2);
  run(s, 120);
  assert.ok(wc.built && prodRate(s, 'log') > 0, 'statystyka liczy pnie');
  startUpgrade(s, wc); run(s, 120); assert.equal(wc.lvl, 2);
  assert.equal(moveBuilding(s, hq, cx + 5, cy + 5).ok, false);
  const [ox, oy] = [wc.x, wc.y], [nx, ny] = near(s, cx - 4, cy - 3);
  assert.ok(canMove(s, wc, nx, ny).ok);
  assert.ok(moveBuilding(s, wc, nx, ny).ok);
  assert.equal(s.bld[idx(ox, oy)], 0); assert.equal(s.bld[idx(nx, ny)], wc.id);
  assert.equal(wc.lvl, 2); assert.equal(s.buildings.filter(b => b.type === 'woodcutter').length, 1);
  assert.equal(moveBuilding(s, wc, hq.x, hq.y).ok, false);
  const before = stock(s, 'log') + (wc.out.log || 0);
  run(deserialize(serialize(s)), 5);
  run(s, 150);
  assert.ok(wc.worker, 'pracownik wrócił'); assert.ok(stock(s, 'log') + (wc.out.log || 0) > before, 'drwal pracuje dalej');
  for (const b of s.buildings) for (const g in b.res) assert.ok(b.res[g] >= 0 && b.res[g] <= (b.out[g] || 0) + 1);
});

test('scenariusze: mapy są grywalne, cele i limity działają', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = newGame(seed, undefined, 'islands');
    assert.equal(s.w, 64);
    const land = s._reach.reduce((a, v) => a + v, 0), water = s.terrain.filter(v => v === 1).length;
    assert.ok(land >= 60, `seed ${seed}: ląd przy magazynie ${land}`);
    assert.ok(water > s.terrain.length * 0.35, `seed ${seed}: woda ${water}`);
    assert.equal(deserialize(serialize(s)).terrain.join(), s.terrain.join());
  }
  const w = newGame(7, undefined, 'winter');
  w.time = 301; assert.equal(seasonOf(w), 3); w.time = 151; assert.equal(seasonOf(w), 1);
  const t = newGame(8, undefined, 'trader');
  hqOf(t).out.food = 9000;
  let ev = run(t, 5); assert.ok(!t.scenDone);
  hqOf(t).out.coin = 25; ev = run(t, 2);
  assert.ok(t.scenDone === 'win' && ev.some(e => e.k === 'scenWin'));
  const t2 = newGame(8, undefined, 'trader'); hqOf(t2).out.food = 9000; t2.time = 2399;
  ev = run(t2, 3); assert.ok(t2.scenDone === 'lost' && ev.some(e => e.k === 'scenLost'));
  const sg = newGame(9, undefined, 'siege'); hqOf(sg).out.food = 9000;
  ev = run(sg, 330);
  assert.ok(ev.some(e => e.k === 'raid'), 'oblężenie: napad mimo 5 osadników');
  assert.equal(newGame(10).scen, null);
});

test('rozmiary: duże budynki zajmują kilka pól, stare zostają na jednym', () => {
  const { s, cx, cy } = setup(71);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 200, stone: 200, food: 900 });
  assert.equal(tilesOf(hq).length, 4);
  for (const i of tilesOf(hq)) assert.equal(s.bld[i], hq.id);
  const [x, y] = near(s, cx - 5, cy + 3, 'sawmill');
  assert.equal(canPlace(s, 'house', x + 1, y).ok, true);
  const sm = place(s, 'sawmill', x, y);
  assert.deepEqual([sm.w, sm.h], [2, 1]);
  assert.equal(s.bld[idx(x + 1, y)], sm.id);
  assert.equal(canPlace(s, 'house', x + 1, y).ok, false);
  assert.equal(canPlace(s, 'store', x - 1, y).ok, false, 'nachodzi na tartak');
  assert.equal(canPlace(s, 'store', s.w - 2, 5).ok, false);
  assert.ok(canMove(s, sm, x + 1, y).ok, 'przesunięcie o pole na własne miejsce');
  assert.ok(moveBuilding(s, sm, x + 1, y).ok);
  assert.equal(s.bld[idx(x, y)], 0); assert.equal(s.bld[idx(x + 2, y)], sm.id);
  run(s, 120); assert.ok(sm.built);
  assert.equal(removeAt(s, x + 2, y), 'building');
  assert.equal(s.bld[idx(x + 1, y)], 0); assert.equal(s.bld[idx(x + 2, y)], 0);
  // stary zapis: budynki bez rozmiaru zajmują jedno pole i dalej działają
  const st = place(s, 'store', ...near(s, cx + 3, cy + 4, 'store'));
  const raw = JSON.parse(serialize(s));
  const o = raw.buildings.find(b => b.id === st.id); raw.bld[idx(o.x + 1, o.y)] = 0; delete o.w; delete o.h;
  const old = deserialize(JSON.stringify(raw));
  const ob = old.buildings.find(b => b.id === st.id);
  assert.equal(tilesOf(ob).length, 1);
  run(old, 100); assert.ok(ob.built);
  assert.equal(removeAt(old, ob.x, ob.y), 'building');
});

test('sąsiedztwo: ozdoby dają domom miejsca, hałas je odbiera, dostawca przyspiesza warsztat', () => {
  const { s, cx, cy } = setup(72);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 300, stone: 300, food: 900 });
  const [x, y] = near(s, cx - 6, cy + 4);
  const h = place(s, 'house', x, y);
  run(s, 100);
  assert.ok(h.built); assert.equal(h.cf || 0, 0);
  const base = housingOf(s);
  const g1 = place(s, 'garden', ...near(s, x + 1, y + 1, 'garden')), g2 = place(s, 'well', ...near(s, x - 1, y + 1, 'well')), g3 = place(s, 'garden', ...near(s, x, y - 1, 'garden'));
  run(s, 150);
  assert.ok(g1.built && g2.built && g3.built);
  assert.equal(h.cf, 2, 'najwyżej +2'); assert.equal(housingOf(s), base + 2);
  for (const g of [g1, g2, g3]) removeAt(s, g.x, g.y);
  const q = place(s, 'quarry', ...near(s, x + 2, y, 'quarry'));
  run(s, 150);
  assert.ok(q.built); assert.equal(h.cf, -1); assert.equal(housingOf(s), base - 1);
  const wc = place(s, 'woodcutter', ...near(s, cx + 5, cy + 4, 'woodcutter'));
  const near2 = place(s, 'sawmill', ...near(s, wc.x + 1, wc.y + 1, 'sawmill'));
  let far = null;
  for (let i = 0; i < s.terrain.length && !far; i++) { const fx = i % W, fy = (i / W) | 0; if (Math.abs(fx - wc.x) > 7 && canPlace(s, 'sawmill', fx, fy).ok && Math.hypot(fx - cx, fy - cy) < 12) far = place(s, 'sawmill', fx, fy); }
  run(s, 200);
  assert.equal(near2.syn, true); assert.equal(far.syn, false);
});

test('balans: bez pracy nowi nie przychodzą, a straż mierzy w jednego rabusia naraz', () => {
  const { s, cx, cy } = setup(73);
  const hq = hqOf(s); Object.assign(hq.out, { plank: 200, stone: 200, food: 900 });
  for (let k = 0; k < 4; k++) place(s, 'house', ...near(s, cx - 4 + k * 3, cy + 4));
  run(s, 600);
  assert.ok(tooIdle(s), 'sami tragarze bez zajęcia');
  const stalled = s.settlers.length;
  assert.ok(stalled < housingOf(s), 'miejsca są, ale nikt nie przychodzi');
  run(s, 200); assert.equal(s.settlers.length, stalled);
  for (const [t, dx] of [['woodcutter', -6], ['sawmill', -3], ['quarry', 5], ['forester', -8], ['fisher', 8], ['farm', 0]]) place(s, t, ...near(s, cx + dx, cy - 4, t));
  run(s, 600);
  assert.ok(s.settlers.length > stalled, 'praca przyciąga nowych');
  // jedna wieża nie zatrzyma całej bandy naraz
  const t = place(s, 'tower', ...near(s, cx + 2, cy + 2, 'tower'));
  run(s, 200); assert.ok(t.built);
  s.raiders = [0, 1, 2].map(k => ({ id: 900 + k, x: t.x + 1.5, y: t.y + 0.5 + k * 0.3, path: [], hp: 6, st: 'in', loot: {}, home: 0, tb: hq.id, face: 1, wait: 99, hitT: -9, by: 0 }));
  for (const r of s.raiders) r.wait = 0;
  s.raidOn = true; s.peace = false;
  const band = s.raiders.slice(), before = band.map(r => r.hp);
  tick(s, 1 / 30);
  const hit = band.filter((r, k) => r.hp < before[k]).length;
  assert.equal(hit, 1);
});
