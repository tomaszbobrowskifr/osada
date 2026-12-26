// Symulacja osady: czysta logika, bez rysowania. Stan to zwykłe dane (JSON).
import { B, upgCostOf, tradeCost, TRIP_COST, TRIP_TIME, GOODS, TECHS, KNOW_MAX, sizeOf, NOISY, SYNERGY, NEAR } from './defs.js';
let TECH = {};   // wynalazki stanu, który właśnie jest liczony

// Rozmiar mapy zależy od gry: ustawia go newGame albo deserialize.
export let W = 48, H = 48, N = W * H;
function setDims(w, h) { W = w; H = h; N = w * h; }
export const MAP_SIZES = [48, 64, 80];
export const CAP = 4;            // ile towaru mieści się w budynku produkcyjnym
const BUILD_TIME = 6;            // sekundy pracy budowniczego
const PROC_IN = 3;             // ile surowca czeka w budynku przetwórczym
const GOALS_V = 8;
export const BRIDGE_COST = 2;    // deski za każde pole mostu
export const CHARM_MAX = 8;      // tyle uroku najbardziej przyspiesza przybywanie osadników
const wet = (state, i) => state.terrain[i] === 1 && !state.road[i];
/** Czy zbyt wielu osadników nie ma zajęcia, żeby przybyli następni. */
export const tooIdle = (state) => (state.idle || 0) > Math.max(4, state.settlers.length * 0.2);
export const charmOf = (state) => state.buildings.reduce((a, b) => a + (b.built ? B[b.type].charm || 0 : 0), 0);
const SEASON_LEN = 150;         // sekundy; rok to cztery pory
export const SEASONS = ['Wiosna', 'Lato', 'Jesień', 'Zima'];
export const seasonOf = (state) => { const q = Math.floor(state.time / SEASON_LEN) % 4; return state.scen === 'winter' && q === 2 ? 3 : q; };
// Scenariusze: gotowe wyzwania z własnym celem. Po wygranej lub przegranej gra toczy się dalej.
export const SCENARIOS = {
  islands: { n: 'Archipelag', d: 'Dużo wody, mało lądu. Sięgaj po kolejne wyspy mostami i zbuduj zamek.', goal: 'Zbuduj zamek na archipelagu', size: 64, water: 0.43, win: s => has(s, 'castle') },
  winter: { n: 'Długa zima', d: 'Jesieni nie ma: zima trwa pół roku. Doprowadź osadę do 30 osadników.', goal: 'Osiągnij 30 osadników mimo długiej zimy', size: 48, win: s => s.settlers.length >= 30 },
  trader: { n: 'Kupiecka fortuna', d: 'Zgromadź 25 monet przed końcem czwartego roku (40 minut gry).', goal: 'Zgromadź 25 monet', size: 48, limit: 2400, win: s => stock(s, 'coin') >= 25 },
  siege: { n: 'Pod oblężeniem', d: 'Rabusie przychodzą od początku i często. Odeprzyj 4 napady z rzędu bez żadnej straty.', goal: 'Odeprzyj 4 napady z rzędu bez strat', size: 48, win: s => (s.cleanRaids || 0) >= 4 },
};
function updateScenario(state, ev) {
  const sc = SCENARIOS[state.scen];
  if (!sc || state.scenDone) return;
  if (sc.win(state)) { state.scenDone = 'win'; state.scenTime = state.time; ev.push({ k: 'scenWin', id: state.scen }); }
  else if (sc.limit && state.time > sc.limit) { state.scenDone = 'lost'; ev.push({ k: 'scenLost', id: state.scen }); }
}
const EAT_PERIOD = 60;           // sekundy na jedną porcję żywności na osadnika
const GROW_PERIOD = 25;          // co ile sekund może przybyć osadnik
const FIELD_GROW = 2.5;          // przyrost pola na sekundę (do 100)
const SAPLING_TIME = 120;
const MAX_FIELDS = 6;

const has = (s, type) => s.buildings.some(b => b.type === type && b.built);
export const GOALS = [
  { t: 'Postaw chatę drwala', b: ['woodcutter'], f: s => has(s, 'woodcutter') },
  { t: 'Postaw tartak', b: ['sawmill'], f: s => has(s, 'sawmill') },
  { t: 'Postaw kamieniołom', b: ['quarry'], f: s => has(s, 'quarry') },
  { t: 'Postaw dom', b: ['house'], f: s => has(s, 'house') },
  { t: 'Postaw chatę rybaka nad wodą', b: ['fisher'], f: s => has(s, 'fisher') },
  { t: 'Postaw leśniczówkę, żeby las odrastał', b: ['forester'], f: s => has(s, 'forester') },
  { t: 'Postaw farmę', b: ['farm'], f: s => has(s, 'farm') },
  { t: 'Postaw młyn', b: ['mill'], f: s => has(s, 'mill') },
  { t: 'Postaw piekarnię', b: ['bakery'], f: s => has(s, 'bakery') },
  { t: 'Osiągnij 12 osadników', f: s => s.settlers.length >= 12 },
  { t: 'Zgromadź 20 desek i 20 kamieni', e: 1, f: s => stock(s, 'plank') >= 20 && stock(s, 'stone') >= 20 },
  { t: 'Osiągnij 25 osadników', f: s => s.settlers.length >= 25 },
  { t: 'Postaw szkołę i odkryj wynalazek', c: 1, b: ['school'], f: s => Object.keys(s.tech || {}).length >= 1 },
  { t: 'Ulepsz budynek do trzeciego poziomu', c: 1, f: s => s.buildings.some(b => b.lvl === 3 && b.type !== 'castle') },
  { t: 'Postaw wieżę strażniczą', b: ['tower'], f: s => has(s, 'tower') },
  { t: 'Postaw kopalnię rudy przy złożu', b: ['mine'], f: s => has(s, 'mine') },
  { t: 'Postaw kuźnię', b: ['smithy'], f: s => has(s, 'smithy') },
  { t: 'Ulepsz dowolny budynek', f: s => s.buildings.some(b => b.lvl >= 2 && b.type !== 'castle') },
  { t: 'Postaw skład', b: ['store'], f: s => has(s, 'store') },
  { t: 'Zgromadź 30 porcji żywności', e: 1, f: s => stock(s, 'food') >= 30 },
  { t: 'Postaw targ', b: ['market'], f: s => has(s, 'market') },
  { t: 'Postaw hodowlę świń i rzeźnię', b: ['ranch', 'butcher'], f: s => has(s, 'ranch') && has(s, 'butcher') },
  { t: 'Postaw browar i karczmę', b: ['brewery', 'tavern'], f: s => has(s, 'brewery') && has(s, 'tavern') },
  { t: 'Postaw kopalnię złota i mennicę', b: ['goldmine', 'mint'], f: s => has(s, 'goldmine') && has(s, 'mint') },
  { t: 'Zrealizuj 3 zlecenia kupców', c: 1, f: s => (s.ordersDone || 0) >= 3 },
  { t: 'Postaw przystań i wyślij wyprawę', c: 1, b: ['port'], f: s => (s.trips || 0) >= 1 },
  { t: 'Upiększ osadę: zdobądź 6 punktów uroku', c: 1, f: s => charmOf(s) >= 6 },
  { t: 'Osiągnij 40 osadników', f: s => s.settlers.length >= 40 },
  { t: 'Zbuduj zamek', b: ['castle'], f: s => has(s, 'castle') },
  { t: 'Rozbuduj zamek do czwartego etapu', f: s => s.buildings.some(b => b.type === 'castle' && b.lvl >= 4) },
];

/** Numer pierwszego niezaliczonego celu (albo długość listy, gdy wszystkie zrobione). */
const nextGoal = (state) => { const i = GOALS.findIndex(g => !state.done[g.t]); return i < 0 ? GOALS.length : i; };

// ---------- losowość ----------
function rnd(state) {
  let t = (state.rng = (state.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function hash2(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, seed) {
  return noise(x / 10, y / 10, seed) * 0.6 + noise(x / 4.5, y / 4.5, seed + 7) * 0.3 + noise(x / 2, y / 2, seed + 13) * 0.1;
}

// ---------- pomocnicze ----------
const mk = (n) => new Array(n).fill(0);
export const idx = (x, y) => x + y * W;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const tileOf = (s) => Math.floor(s.x) + Math.floor(s.y) * W;
export const getB = (state, id) => state._bm.get(id);
export const hqOf = (state) => state.buildings[0];
export const housingOf = (state) => state.buildings.reduce((a, b) => a + (b.built ? (B[b.type].housing || 0) * (b.type === 'castle' ? (b.lvl || 1) : 1) + (b.type === 'house' ? (b.lvl === 3 ? 6 : b.lvl === 2 ? 3 : 0) + (b.cf || 0) : 0) : 0), 0);
const isStore = (b) => b.built && !!B[b.type].store;
/** Łączny zapas towaru we wszystkich magazynach. */
export function stock(state, g) {
  let n = 0;
  for (const b of state.buildings) if (isStore(b)) n += b.out[g] || 0;
  return n;
}
function takeStock(state, g) {
  for (const b of state.buildings) if (isStore(b) && (b.out[g] || 0) - (b.res[g] || 0) > 0) { b.out[g]--; return true; }
  return false;
}
/** Handel na targu: oddaje kilka sztuk jednego towaru za jedną sztukę innego. */
export function canTrade(state, give, get) {
  if (!has(state, 'market') || give === get || give === 'tool') return false;
  return freeStock(state, give) >= tradeCost(get, give);
}
function freeStock(state, g) {
  let free = 0;
  for (const b of state.buildings) if (isStore(b)) free += (b.out[g] || 0) - (b.res[g] || 0);
  return free;
}

// Zlecenia kupców: co jakiś czas targ prosi o partię towaru i płaci monetami.
const ORDER_VALUE = { log: 1, stone: 1, grain: 1, food: 1, plank: 2, flour: 2, ore: 2, pig: 3, beer: 3, tool: 6 };
const ORDER_MAKER = { log: 'woodcutter', stone: 'quarry', grain: 'farm', plank: 'sawmill', flour: 'mill', ore: 'mine', pig: 'ranch', beer: 'brewery', tool: 'smithy' };
function updateOrders(state, ev) {
  if (!has(state, 'market')) return;
  if (state.order) {
    if (state.time >= state.order.until) { state.order = null; state.orderAt = state.time + 90; ev.push({ k: 'orderGone' }); }
    return;
  }
  if (state.orderAt == null) state.orderAt = state.time + 30;
  if (state.time < state.orderAt) return;
  const goods = Object.keys(ORDER_VALUE).filter(g => !ORDER_MAKER[g] || has(state, ORDER_MAKER[g]));
  const g = goods[Math.floor(rnd(state) * goods.length)];
  const n = g === 'tool' ? 3 + Math.floor(rnd(state) * 4) : 10 + 5 * Math.floor(rnd(state) * 5);
  state.order = { g, n, coin: Math.max(1, Math.round(n * ORDER_VALUE[g] / 3)), until: state.time + 360 };
  ev.push({ k: 'order' });
}
// Wyprawy z przystani: łódź zabiera prowiant i deski, wraca z losowym ładunkiem.
const LOOT = [['stone', 10, 6], ['ore', 5, 4], ['gold', 3, 3], ['coin', 3, 3], ['tool', 2, 2], ['pig', 3, 3], ['beer', 4, 3], ['grain', 10, 6]];
export const canSendTrip = (state, b) => !!b && b.built && B[b.type].port && !b.trip && Object.entries(TRIP_COST).every(([g, n]) => freeStock(state, g) >= n);
export function sendTrip(state, b) {
  if (!canSendTrip(state, b)) return false;
  for (const [g, n] of Object.entries(TRIP_COST)) for (let i = 0; i < n; i++) takeStock(state, g);
  b.trip = state.time + TRIP_TIME;
  return true;
}
// ---------- rabusie ----------
// Napad nikogo nie krzywdzi i niczego nie niszczy: rabusie idą do najbliższego magazynu, biorą po kilka
// towarów i uciekają. Wieże i koszary przepędzają ich, a odebrany łup wraca do magazynu głównego.
const RAID_MIN_POP = 12, RAIDER_HP = 6, RAIDER_SPEED = 1.5, RAIDER_LOOT = 4;
export function setPeace(state, on) { state.peace = !!on; if (on) { state.raiders = []; state.raidOn = false; state.raidAt = null; state.raidWarned = false; } }
function moveAlong(e, sp, dt) {
  let remain = sp * dt;
  while (remain > 0 && e.path.length) {
    const t = e.path[0], tx = (t % W) + 0.5, ty = ((t / W) | 0) + 0.5, dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.01) e.face = dx > 0 ? 1 : -1;
    if (d <= remain) { e.x = tx; e.y = ty; remain -= d; e.path.shift(); } else { e.x += (dx / d) * remain; e.y += (dy / d) * remain; remain = 0; }
  }
  return e.path.length === 0;
}
/** Zaczyna napad: rabusie pojawiają się daleko od magazynów. Zwraca ich liczbę. */
export function startRaid(state, ev = []) {
  const stores = state.buildings.filter(b => b.built && isStore(b));
  let home = -1, best = -1;
  for (let k = 0; k < 60; k++) {
    const i = Math.floor(rnd(state) * N);
    if (!state._reach[i] || state.terrain[i] !== 0 || state.bld[i]) continue;
    const d = Math.min(...stores.map(b => Math.hypot(b.x - (i % W), b.y - ((i / W) | 0))));
    if (d > best) { best = d; home = i; }
  }
  if (home < 0) return 0;
  // większa osada kusi większą bandę; w oblężeniu każda kolejna banda jest o jednego większa
  const n = Math.min(12, state.scen === 'siege' ? 3 + (state.raids || 0) : 2 + Math.floor(state.settlers.length / 12));
  let made = 0;
  for (let k = 0; k < n; k++) {
    let tb = null, path = null;
    for (const b of stores) { const p = findPath(state, home, idx(b.x, b.y)); if (p && (!path || p.length < path.length)) { path = p; tb = b; } }
    if (!path) break;
    state.raiders.push({ id: state.nextId++, x: (home % W) + 0.5, y: ((home / W) | 0) + 0.5, path, hp: RAIDER_HP, st: 'in', loot: {}, home, tb: tb.id, face: 1, wait: k * 0.8, hitT: -9, by: 0 });
    made++;
  }
  if (made) { state.raidOn = true; state.raidStolen = 0; state.raidBeaten = 0; ev.push({ k: 'raid', n: made }); }
  return made;
}
function updateRaiders(state, dt, ev) {
  if (!state.raiders.length) return;
  const guards = state.buildings.filter(b => b.built && B[b.type].guard);
  // każda straż mierzy naraz w jednego, najbliższego rabusia: duża banda wymaga kilku wież
  for (const g of guards) {
    let tr = null, td = B[g.type].radius + 0.5;
    for (const r of state.raiders) {
      if (r.wait > 0 || r.hp <= 0) continue;
      const d = Math.hypot(g.x + 0.5 - r.x, g.y + 0.5 - r.y);
      if (d <= td) { td = d; tr = r; }
    }
    if (tr) { tr.hp -= B[g.type].guard * (TECH.guard ? 1.5 : 1) * dt; tr.hitT = state.time; tr.by = g.id; }
  }
  for (const r of state.raiders) {
    if (r.wait > 0) { r.wait -= dt; continue; }
    if (r.hp <= 0) {   // przepędzony: łup wraca do magazynu
      const hq = hqOf(state);
      for (const g in r.loot) { hq.out[g] = (hq.out[g] || 0) + r.loot[g]; state.raidStolen -= r.loot[g]; }
      r.gone = true; state.raidBeaten++;
      continue;
    }
    if (!moveAlong(r, RAIDER_SPEED, dt)) continue;
    if (r.st === 'out') { r.gone = true; continue; }
    const b = getB(state, r.tb);
    if (b && isStore(b)) {
      for (let k = 0; k < RAIDER_LOOT; k++) {
        let pick = null, most = 0;
        for (const g of GOODS) { const have = (b.out[g] || 0) - (b.res[g] || 0); if (have > most) { most = have; pick = g; } }
        if (!pick) break;
        b.out[pick]--; r.loot[pick] = (r.loot[pick] || 0) + 1; state.raidStolen++;
      }
    }
    r.st = 'out';
    r.path = findPath(state, tileOf(r), r.home) || [];
    if (!r.path.length) r.gone = true;
  }
  state.raiders = state.raiders.filter(r => !r.gone);
  if (!state.raiders.length && state.raidOn) {
    state.raidOn = false; state.raidAt = state.time + 420 + Math.floor(rnd(state) * 240); state.raidWarned = false;
    state.raids = (state.raids || 0) + 1;
    state.cleanRaids = state.raidStolen > 0 ? 0 : (state.cleanRaids || 0) + 1;
    if (state.scen === 'siege') state.raidAt = state.time + 150 + Math.floor(rnd(state) * 60);
    ev.push({ k: 'raidEnd', stolen: state.raidStolen, beaten: state.raidBeaten });
  }
}
function scheduleRaids(state, ev) {
  if (state.peace || state.raidOn) return;
  if (state.raidAt == null) state.raidAt = state.time + (state.scen === 'siege' ? 300 : 480);
  if (state.scen !== 'siege' && state.settlers.length < RAID_MIN_POP) { state.raidAt = Math.max(state.raidAt, state.time + 120); return; }
  if (!state.raidWarned && state.time >= state.raidAt - 45) { state.raidWarned = true; ev.push({ k: 'raidSoon' }); }
  if (state.time >= state.raidAt && !startRaid(state, ev)) state.raidAt = state.time + 120;
}

// Wydarzenia: co kilka minut coś się dzieje. Część wymaga decyzji gracza, część to łut szczęścia.
export const EVENTS = {
  wanderers: { t: 'Wędrowcy', d: 'Dwoje wędrowców prosi o gościnę i chce zostać w osadzie na stałe.', yes: 'Ugość ich', cost: { food: 8 }, ok: s => s.settlers.length + 2 <= housingOf(s) },
  smith: { t: 'Wędrowny kowal', d: 'Kowal w drodze oferuje 2 narzędzia.', yes: 'Kup narzędzia', cost: { coin: 3 }, ok: s => stock(s, 'coin') > 0 },
  mason: { t: 'Kamieniarz', d: 'Wędrowny kamieniarz odda 12 kamieni w zamian za deski.', yes: 'Wymień', cost: { plank: 6 } },
  feast: { t: 'Święto plonów', d: 'Osadnicy chcą urządzić święto. Przez 3 minuty będą chodzić szybciej, a nowi przybędą częściej.', yes: 'Urządź święto', cost: { food: 15 } },
};
const LUCK = ['harvest', 'find', 'driftwood'];
function updateEvents(state, ev) {
  if (state.event) {
    if (state.time >= state.event.until) { state.event = null; state.eventAt = state.time + 200; }
    return;
  }
  if (state.eventAt == null) state.eventAt = state.time + 240;
  if (state.time < state.eventAt) return;
  const ids = [...Object.keys(EVENTS).filter(id => !EVENTS[id].ok || EVENTS[id].ok(state)), ...LUCK.filter(id => id !== 'harvest' || (seasonOf(state) !== 3 && state.field.some(v => v > 0 && v < 100)))];
  const id = ids[Math.floor(rnd(state) * ids.length)], hq = hqOf(state);
  if (EVENTS[id]) { state.event = { id, until: state.time + 150 }; ev.push({ k: 'event', id }); return; }
  state.eventAt = state.time + 240;
  if (id === 'harvest') for (let i = 0; i < N; i++) { if (state.field[i] > 0) state.field[i] = Math.min(100, state.field[i] + 40); }
  else if (id === 'find') hq.out.gold = (hq.out.gold || 0) + 3;
  else hq.out.log = (hq.out.log || 0) + 8;
  ev.push({ k: 'luck', id });
}
export const canAcceptEvent = (state) => !!state.event && Object.entries(EVENTS[state.event.id].cost).every(([g, n]) => freeStock(state, g) >= n);
/** Rozstrzyga bieżące wydarzenie: przyjęcie (jeśli stać) albo odmowę. */
export function resolveEvent(state, accept) {
  if (!state.event || (accept && !canAcceptEvent(state))) return false;
  const id = state.event.id, hq = hqOf(state);
  state.event = null; state.eventAt = state.time + 240;
  if (!accept) return true;
  for (const [g, n] of Object.entries(EVENTS[id].cost)) for (let i = 0; i < n; i++) takeStock(state, g);
  if (id === 'wanderers') for (let i = 0; i < 2 && state.settlers.length < housingOf(state); i++) addSettler(state, hq.x + 0.5, hq.y + 0.5);
  else if (id === 'smith') hq.out.tool = (hq.out.tool || 0) + 2;
  else if (id === 'mason') hq.out.stone = (hq.out.stone || 0) + 12;
  else if (id === 'feast') state.cheer = Math.max(state.cheer || 0, state.time) + 180;
  return true;
}
function updateTrips(state, ev) {
  for (const b of state.buildings) {
    if (!b.trip || state.time < b.trip) continue;
    const [g, base, extra] = LOOT[Math.floor(rnd(state) * LOOT.length)], n = base + Math.floor(rnd(state) * (extra + 1)), hq = hqOf(state);
    b.trip = 0; hq.out[g] = (hq.out[g] || 0) + n; state.trips = (state.trips || 0) + 1;
    ev.push({ k: 'trip', g, n });
  }
}
export const canFillOrder = (state) => !!state.order && freeStock(state, state.order.g) >= state.order.n;
export function fillOrder(state) {
  if (!canFillOrder(state)) return false;
  const o = state.order, hq = hqOf(state);
  for (let i = 0; i < o.n; i++) takeStock(state, o.g);
  hq.out.coin = (hq.out.coin || 0) + o.coin;
  state.ordersDone = (state.ordersDone || 0) + 1;
  state.order = null; state.orderAt = state.time + 120;
  return true;
}
export function trade(state, give, get) {
  if (!canTrade(state, give, get)) return false;
  for (let i = 0; i < tradeCost(get, give); i++) takeStock(state, give);
  const hq = hqOf(state);
  hq.out[get] = (hq.out[get] || 0) + 1;
  return true;
}
const speedOf = (b) => (b.lvl === 3 ? 0.4 : b.lvl === 2 ? 0.6 : 1) * (TECH.craft ? 0.85 : 1) * (b.syn ? 0.85 : 1);
const capOf = (b) => (b.lvl === 3 ? CAP + 4 : b.lvl === 2 ? CAP + 2 : CAP);

function derive(state) {
  state._bm = new Map(state.buildings.map(b => [b.id, b]));
  // osiągalność lądu od magazynu
  const reach = new Uint8Array(N);
  const hq = hqOf(state);
  const q = [idx(hq.x, hq.y)];
  reach[q[0]] = 1;
  while (q.length) {
    const i = q.pop(), x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny)) continue;
      const j = idx(nx, ny);
      if (reach[j] || wet(state, j)) continue;
      if (dx && dy && (wet(state, idx(nx, y)) || wet(state, idx(x, ny)))) continue;
      reach[j] = 1; q.push(j);
    }
  }
  state._reach = reach;
}

// ---------- mapa ----------
const DEPOSIT = { ore: [177, 0.9, 3, 30, 8], gold: [277, 0.93, 4, 22, 11] };   // szum, próg, ziarno ilości, ilość, odległość od magazynu
const depositHere = (k, x, y, seed) => noise(x / 2.2, y / 2.2, seed + DEPOSIT[k][0]) > DEPOSIT[k][1];
/** Dodaje złoża do zapisu sprzed ich wprowadzenia, tylko na wolnej trawie. */
function addDepositsToOldSave(s, k) {
  s[k] = mk(N);
  const [, , q, base, ring] = DEPOSIT[k];
  const hq = hqOf(s);
  let best = -1, bd = Infinity;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = idx(x, y);
    if (!freeGrass(s, i) || !clearAround(s, x, y)) continue;
    if (depositHere(k, x, y, s.seed)) { s[k][i] = base + Math.floor(hash2(x, y, s.seed + q) * 12); continue; }
    const d = Math.abs(Math.hypot(x - hq.x, y - hq.y) - ring);
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) for (const j of [best, best - 1, best + 1, best - W, best + W]) if (j === best || freeGrass(s, j)) s[k][j] = base + 8;
}
function genMap(s) {
  const cx = W >> 1, cy = H >> 1, seed = s.seed;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)) / (W / 2);
    const edge = d > 0.8 ? (d - 0.8) * 2.5 : 0;
    const dc = Math.hypot(x - cx, y - cy);
    const e = fbm(x, y, seed) - edge;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1 || (e < (s.water || 0.34) && dc > 5)) { s.terrain[i] = 1; continue; }
    if (dc <= 3) continue;
    if (fbm(x + 100, y + 100, seed + 31) > 0.56) s.tree[i] = 1;
    else if (noise(x / 2.5, y / 2.5, seed + 77) > 0.86) s.rock[i] = 10 + Math.floor(hash2(x, y, seed) * 8);
    else if (depositHere('ore', x, y, seed)) s.ore[i] = DEPOSIT.ore[3] + Math.floor(hash2(x, y, seed + 3) * 12);
    else if (depositHere('gold', x, y, seed)) s.gold[i] = DEPOSIT.gold[3] + Math.floor(hash2(x, y, seed + 4) * 12);
  }
  const blob = (bx, by, r, fn) => {
    for (let y = by - r; y <= by + r; y++) for (let x = bx - r; x <= bx + r; x++) {
      if (Math.hypot(x - bx, y - by) > r + 0.3) continue;
      const i = idx(x, y); s.terrain[i] = 0; s.tree[i] = 0; s.rock[i] = 0; s.ore[i] = 0; s.gold[i] = 0; fn(i, x, y);
    }
  };
  // staw blisko magazynu, żeby rybak miał gdzie łowić
  for (let y = cy - 10; y <= cy - 6; y++) for (let x = cx; x <= cx + 4; x++) {
    if (Math.hypot(x - cx - 2, y - cy + 8) <= 2.3) { const i = idx(x, y); s.terrain[i] = 1; s.tree[i] = 0; s.rock[i] = 0; s.ore[i] = 0; s.gold[i] = 0; }
  }
  blob(cx - 9, cy - 2, 4, (i) => { s.tree[i] = 1; });
  blob(cx + 7, cy + 3, 2, (i, x, y) => { s.rock[i] = 12 + Math.floor(hash2(x, y, seed) * 6); });
  blob(cx - 4, cy + 8, 1, (i) => { s.ore[i] = 40; });
  blob(cx + 6, cy + 9, 1, (i) => { s.gold[i] = 30; });
}

export function newGame(seed = (Math.random() * 2 ** 31) | 0, size = 48, scen = null) {
  if (scen && SCENARIOS[scen]) size = SCENARIOS[scen].size;
  setDims(size, size);
  const s = {
    v: 1, gv: GOALS_V, w: size, h: size, scen: SCENARIOS[scen] ? scen : null, water: SCENARIOS[scen]?.water || 0, seed, rng: seed | 0, time: 0, nextId: 1,
    terrain: mk(N), tree: mk(N), rock: mk(N), ore: mk(N), gold: mk(N), road: mk(N), field: mk(N), bld: mk(N),
    buildings: [], settlers: [], eat: 0, grow: 0, hungry: false, goal: 0, done: {}, raiders: [], tech: {}, know: 0, sec: 0, asg: 0,
  };
  genMap(s);
  const cx = W >> 1, cy = H >> 1;
  s._bm = new Map();
  for (const i of [idx(cx, cy), idx(cx + 1, cy), idx(cx, cy - 1), idx(cx + 1, cy - 1)]) { s.terrain[i] = 0; s.tree[i] = 0; s.rock[i] = 0; s.ore[i] = 0; s.gold[i] = 0; }
  const hq = addBuilding(s, 'hq', cx, cy);
  hq.built = true;
  hq.out = { log: 0, plank: 24, stone: 12, grain: 0, flour: 0, food: 30, pig: 0, beer: 0, ore: 0, tool: 0, gold: 0, coin: 0 };
  if (s.scen === 'islands') { hq.out.plank += 16; hq.out.stone += 10; }   // na pierwsze mosty
  if (s.scen === 'siege') { hq.out.stone += 10; }                          // na pierwszą wieżę
  for (let i = 0; i < 5; i++) addSettler(s, cx + 0.5 + (i - 2) * 0.45, cy + 1.5);
  derive(s);
  return s;
}

export function serialize(state) {
  return JSON.stringify(state, (k, v) => (k[0] === '_' ? undefined : v));
}
export function deserialize(str) {
  const s = JSON.parse(str);
  if (!s || s.v !== 1 || !Array.isArray(s.terrain) || !s.buildings?.length) throw new Error('Nieprawidłowy zapis gry');
  s.w = s.w || 48; s.h = s.h || 48;
  if (s.terrain.length !== s.w * s.h) throw new Error('Nieprawidłowy zapis gry');
  setDims(s.w, s.h);
  derive(s);
  // Cele zalicza się raz na zawsze, w dowolnej kolejności. Starsze zapisy pamiętały tylko numer bieżącego celu
  // (zerowany przy każdej zmianie listy), więc odtwarzamy z nich, co się da: wszystko przed najdalszym
  // celem spełnionym teraz uznajemy za dawno zrobione. Nie dotyczy to nowych celów z licznikami.
  if (!s.done) {
    s.done = {};
    let last = (s.gv === GOALS_V ? s.goal || 0 : 0) - 1;
    GOALS.forEach((g, i) => { if (!g.c && !g.e && g.f(s)) last = Math.max(last, i); });
    GOALS.forEach((g, i) => { if (g.c ? g.f(s) : i <= last) s.done[g.t] = 1; });
  }
  s.gv = GOALS_V;
  s.raiders = s.raiders || [];
  s.tech = s.tech || {}; s.know = s.know || 0;
  s.goal = nextGoal(s);
  // zapisy sprzed wprowadzenia rudy i złota dostają złoża na wolnej trawie
  const hadOre = Array.isArray(s.ore), hadGold = Array.isArray(s.gold);
  if (!hadOre) s.ore = mk(N);
  if (!hadGold) s.gold = mk(N);
  if (!hadOre) addDepositsToOldSave(s, 'ore');
  if (!hadGold) addDepositsToOldSave(s, 'gold');
  return s;
}

/** Pola zajmowane przez budynek: od kotwicy w prawo i w górę. Stare budynki bez rozmiaru zajmują jedno pole. */
export function tilesOf(b, x = b.x, y = b.y) {
  const out = [];
  for (let dy = 0; dy < (b.h || 1); dy++) for (let dx = 0; dx < (b.w || 1); dx++) out.push(idx(x + dx, y - dy));
  return out;
}
/** Odległość między budynkami liczona od ich krawędzi (0 = stykają się lub nachodzą). */
function gapOf(a, b) {
  const dx = Math.max(0, b.x - (a.x + (a.w || 1) - 1), a.x - (b.x + (b.w || 1) - 1));
  const dy = Math.max(0, (b.y - (b.h || 1) + 1) - a.y, (a.y - (a.h || 1) + 1) - b.y);
  return Math.max(dx, dy);
}
function updateNeighbours(state) {
  const built = state.buildings.filter(b => b.built);
  for (const b of built) {
    if (b.type === 'house') {
      let cf = 0;
      for (const o of built) {
        if (o === b || gapOf(b, o) > NEAR) continue;
        if (B[o.type].charm || B[o.type].cheer) cf++;
        else if (NOISY.includes(o.type)) cf--;
      }
      b.cf = Math.max(-1, Math.min(2, cf));
    } else if (SYNERGY[b.type]) b.syn = built.some(o => o.type === SYNERGY[b.type] && gapOf(b, o) <= NEAR);
  }
}
function addBuilding(state, type, x, y, size = sizeOf(type)) {
  const b = { id: state.nextId++, type, x, y, w: size[0], h: size[1], built: false, prog: 0, del: {}, inc: {}, out: {}, res: {}, inp: {}, worker: 0, builder: 0, st: '' };
  state.buildings.push(b);
  for (const i of tilesOf(b)) { state.bld[i] = b.id; state.tree[i] = 0; state.field[i] = 0; state.road[i] = 0; }
  state._bm.set(b.id, b);
  return b;
}
function addSettler(state, x, y) {
  const s = { id: state.nextId++, x, y, task: null, path: [], carry: null, bid: 0, wait: 1, inside: false, face: 1 };
  state.settlers.push(s);
  return s;
}

// ---------- szukanie drogi (A*) ----------
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
function astar(state, from, to, cost, diag) {
  if (from === to) return [];
  const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const hf = [], hn = [];
  const push = (f, n) => {
    let i = hf.length; hf.push(f); hn.push(n);
    while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hn[i] = hn[p]; i = p; }
    hf[i] = f; hn[i] = n;
  };
  const pop = () => {
    const top = hn[0], f = hf.pop(), n = hn.pop(), len = hf.length;
    if (len) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1; if (c >= len) break;
        if (c + 1 < len && hf[c + 1] < hf[c]) c++;
        if (hf[c] >= f) break;
        hf[i] = hf[c]; hn[i] = hn[c]; i = c;
      }
      hf[i] = f; hn[i] = n;
    }
    return top;
  };
  const tx = to % W, ty = (to / W) | 0;
  const minC = diag ? 1 : 0.3;
  const hfn = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return minC * (diag ? Math.max(dx, dy) + 0.414 * Math.min(dx, dy) : dx + dy); };
  g[from] = 0; push(hfn(from % W, (from / W) | 0), from);
  const nd = diag ? 8 : 4;
  while (hf.length) {
    const cur = pop();
    if (cur === to) {
      const path = [];
      for (let n = to; n !== from; n = came[n]) path.push(n);
      return path.reverse();
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const x = cur % W, y = (cur / W) | 0;
    for (let k = 0; k < nd; k++) {
      const dx = DIRS[k][0], dy = DIRS[k][1], nx = x + dx, ny = y + dy;
      if (!inMap(nx, ny)) continue;
      const j = idx(nx, ny);
      if (closed[j]) continue;
      const c = cost(j);
      if (c === Infinity) continue;
      if (dx && dy && (wet(state, idx(nx, y)) || wet(state, idx(x, ny)))) continue;
      const ng = g[cur] + c * DIRS[k][2];
      if (ng < g[j]) { g[j] = ng; came[j] = cur; push(ng + hfn(nx, ny), j); }
    }
  }
  return null;
}

export function findPath(state, from, to) {
  if (wet(state, from) || wet(state, to)) return null;
  return astar(state, from, to, (j) => {
    if (wet(state, j)) return Infinity;
    if (state.road[j]) return 1;
    if (state.bld[j]) return j === to ? 2 : 5;
    if (state.tree[j] || state.rock[j] || state.field[j] || state.ore[j] || state.gold[j]) return 3.5;
    return 2;
  }, true);
}

// ---------- akcje gracza ----------
export function canRoadTile(state, i) {
  if (state.terrain[i] === 1) { const x = i % W, y = (i / W) | 0; return x > 0 && y > 0 && x < W - 1 && y < H - 1; }   // most
  return !state.bld[i] && !state.rock[i] && !state.ore[i] && !state.gold[i];
}
/** Ile desek kosztują nowe pola mostu na trasie. */
export const bridgeCost = (state, tiles) => tiles.filter(i => state.terrain[i] === 1 && !state.road[i]).length * BRIDGE_COST;
export function canPlace(state, type, x, y, size = sizeOf(type)) {
  const [w, h] = size;
  let water = false;
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const tx = x + dx, ty = y - dy;
    if (!inMap(tx, ty)) return { ok: false, why: 'Poza mapą' };
    const i = idx(tx, ty);
    if (state.terrain[i] === 1) return { ok: false, why: w * h > 1 ? 'Budynek nie mieści się na lądzie' : 'Na wodzie nie da się budować' };
    if (!state._reach[i]) return { ok: false, why: 'Osadnicy tu nie dojdą' };
    if (state.bld[i]) return { ok: false, why: w * h > 1 ? 'Za mało wolnego miejsca' : 'To miejsce jest zajęte' };
    if (state.rock[i]) return { ok: false, why: 'Na skałach nie da się budować' };
    if (state.ore[i] || state.gold[i]) return { ok: false, why: 'Na złożu nie da się budować' };
    water = water || nearWater(state, tx, ty);
  }
  if (B[type]?.port && !water) return { ok: false, why: 'Przystań musi stać przy wodzie' };
  if (type === 'castle' && state.buildings.some(b => b.type === 'castle')) return { ok: false, why: 'Zamek może być tylko jeden' };
  return { ok: true };
}
export function place(state, type, x, y) {
  if (!canPlace(state, type, x, y).ok || !B[type] || type === 'hq') return null;
  const i = idx(x, y);
  state.tree[i] = 0; state.field[i] = 0; state.road[i] = 0;
  return addBuilding(state, type, x, y);
}
/** Buduje drogę od pola a do pola b. Zwraca liczbę nowych odcinków, -1, gdy się nie da, albo -2, gdy brakuje desek na most. */
export function placeRoad(state, a, b) {
  const tiles = planRoad(state, a, b);
  if (!tiles) return -1;
  const cost = bridgeCost(state, tiles);
  if (cost > freeStock(state, 'plank')) return -2;
  for (let k = 0; k < cost; k++) takeStock(state, 'plank');
  let n = 0;
  for (const i of tiles) {
    if (!state.road[i]) { state.road[i] = 1; state.tree[i] = 0; state.field[i] = 0; n++; }
  }
  if (cost) derive(state);
  return n;
}
/** Wyznacza przebieg drogi od a do b bez budowania. Zwraca listę pól albo null. */
export function planRoad(state, a, b) {
  if (!canRoadTile(state, b) || (a !== b && !canRoadTile(state, a))) return null;
  const path = astar(state, a, b, (j) => {
    if (!canRoadTile(state, j)) return Infinity;
    return state.road[j] ? 0.3 : state.terrain[j] === 1 ? 3 : state.tree[j] ? 3 : 1;
  }, false);
  return path ? [a, ...path] : null;
}
/** Czy budynek da się przenieść na pole (x, y). */
export function canMove(state, b, x, y) {
  if (!b || b.type === 'hq') return { ok: false, why: 'Magazynu głównego nie można przenieść' };
  const own = tilesOf(b);
  for (const i of own) state.bld[i] = 0;   // własne pola nie przeszkadzają
  const r = canPlace(state, b.type === 'castle' ? 'house' : b.type, x, y, [b.w || 1, b.h || 1]);
  for (const i of own) state.bld[i] = b.id;
  return r;
}
/** Przenosi budynek w nowe miejsce razem z zapasami i poziomem. Pracownik dojdzie sam. */
export function moveBuilding(state, b, x, y) {
  const r = canMove(state, b, x, y);
  if (!r.ok) return r;
  for (const s of state.settlers) {
    const t = s.task;
    if (!t) continue;
    if (t.k === 'carry' && (t.from === b.id || t.to === b.id)) { cancelCarry(state, s); s.carry = null; s.path = []; }
    else if (t.k === 'build' && t.b === b.id) { s.task = null; s.path = []; s.wait = 0.3; }
  }
  b.builder = 0;
  releaseWorker(state, b);
  for (const i of tilesOf(b)) state.bld[i] = 0;
  b.x = x; b.y = y;
  for (const i of tilesOf(b)) { state.tree[i] = 0; state.field[i] = 0; state.road[i] = 0; state.bld[i] = b.id; }
  return { ok: true };
}
// Statystyka produkcji: ile sztuk towaru wyszło z budynków w ostatnich około 5 minutach.
const STAT_WIN = 300;
function countProd(state, g) { const st = state.stat || (state.stat = { t0: state.time, cur: {}, prev: {} }); st.cur[g] = (st.cur[g] || 0) + 1; }
export function prodRate(state, g) {
  const st = state.stat;
  if (!st) return 0;
  const f = Math.min(1, (state.time - st.t0) / STAT_WIN);
  return Math.round((st.cur[g] || 0) + (st.prev[g] || 0) * (1 - f));
}
/** Usuwa budynek (poza magazynem), drogę albo pole. Zwraca co usunięto; 'needed', gdy most jest jedynym dojściem. */
export function removeAt(state, x, y) {
  if (!inMap(x, y)) return null;
  const i = idx(x, y);
  const id = state.bld[i];
  if (id) {
    const b = getB(state, id);
    if (b.type === 'hq') return null;
    for (const j of tilesOf(b)) state.bld[j] = 0;
    state._bm.delete(id);
    state.buildings.splice(state.buildings.indexOf(b), 1);
    for (const s of state.settlers) if (s.bid === id) { s.bid = 0; s.task = null; s.inside = false; s.carry = null; s.path = []; s.wait = 0.5; }
    return 'building';
  }
  if (state.road[i] && state.terrain[i] === 1) {
    state.road[i] = 0; derive(state);
    const cut = state.buildings.some(b => !state._reach[idx(b.x, b.y)]) || state.settlers.some(s => !state._reach[tileOf(s)]);
    if (cut) { state.road[i] = 1; derive(state); return 'needed'; }
    return 'bridge';
  }
  if (state.road[i]) { state.road[i] = 0; return 'road'; }
  if (state.field[i]) { state.field[i] = 0; return 'field'; }
  return null;
}

/** Wstrzymuje lub wznawia pracę budynku. Wstrzymany zwalnia pracownika do noszenia towarów. */
export function setPaused(state, b, paused) {
  b.paused = !!paused;
  if (paused) releaseWorker(state, b);
}
function releaseWorker(state, b) {
  for (const s of state.settlers) if (s.bid === b.id) { s.bid = 0; s.task = null; s.inside = false; s.carry = null; s.path = []; s.wait = 0.5; }
  b.worker = 0; b.st = '';
}

// ---------- ruch ----------
function step(state, s, dt) {
  if (!s.path || !s.path.length) return true;
  const i = tileOf(s);
  let sp = state.road[i] ? 2.6 : (state.tree[i] || state.rock[i]) ? 1.1 : 1.7;
  if (TECH.carts) sp *= 1.15;
  if (state.hungry) sp *= 0.6;
  else if (state.cheer > state.time) sp *= 1.2;
  let remain = sp * dt;
  while (remain > 0 && s.path.length) {
    const t = s.path[0], tx = (t % W) + 0.5, ty = ((t / W) | 0) + 0.5;
    const dx = tx - s.x, dy = ty - s.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 0.01) s.face = dx > 0 ? 1 : -1;
    if (d <= remain) { s.x = tx; s.y = ty; remain -= d; s.path.shift(); }
    else { s.x += (dx / d) * remain; s.y += (dy / d) * remain; remain = 0; }
  }
  return s.path.length === 0;
}

// ---------- praca w budynkach ----------
function freeGrass(state, i) {
  return state.terrain[i] === 0 && !state.tree[i] && !state.rock[i] && !state.ore[i] && !state.gold[i] && !state.road[i] && !state.bld[i] && !state.field[i] && !!state._reach[i];
}
function targeted(state, i, self) {
  for (const o of state.settlers) if (o !== self && o.task && o.task.tile === i && (o.task.ph === 'go' || o.task.ph === 'act')) return true;
  return false;
}
function scan(state, b, r, ok) {
  let best = -1, bd = Infinity;
  for (let y = b.y - r; y <= b.y + r; y++) for (let x = b.x - r; x <= b.x + r; x++) {
    if (!inMap(x, y)) continue;
    const i = idx(x, y);
    if (!ok(i, x, y)) continue;
    const d = Math.hypot(x - b.x, y - b.y) + hash2(x, y, b.id) * 0.5;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function clearAround(state, x, y) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!inMap(x + dx, y + dy)) continue;
    const j = idx(x + dx, y + dy);
    if (state.road[j] || state.bld[j] || state.field[j]) return false;
  }
  return true;
}
const ACT_TIME = { chop: 3, mine: 4, harvest: 2, sow: 2, plant: 2.5, fish: 7, dig: 6, hunt: 8 };
const nearWater = (state, x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inMap(x + dx, y + dy) && state.terrain[idx(x + dx, y + dy)] === 1);

function chooseWork(state, b, s) {
  const r = B[b.type].radius;
  const free = (i) => !targeted(state, i, s);
  switch (b.type) {
    case 'woodcutter': {
      if ((b.out.log || 0) >= capOf(b)) return 'full';
      const t = scan(state, b, r, (i) => state.tree[i] === 1 && state._reach[i] && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'chop' };
    }
    case 'quarry': {
      if ((b.out.stone || 0) >= capOf(b)) return 'full';
      const t = scan(state, b, r, (i) => state.rock[i] > 0 && state._reach[i] && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'mine' };
    }
    case 'farm': {
      if ((b.out.grain || 0) >= capOf(b)) return 'full';
      let fields = 0;
      const ripe = scan(state, b, r, (i) => { if (state.field[i]) fields++; return state.field[i] >= 100 && free(i); });
      if (ripe >= 0) return { tile: ripe, act: 'harvest' };
      if (fields < MAX_FIELDS) {
        const t = scan(state, b, r, (i) => freeGrass(state, i) && free(i));
        if (t >= 0) return { tile: t, act: 'sow' };
      }
      return fields ? 'ok' : 'nores';
    }
    case 'mine': case 'goldmine': {
      const k = B[b.type].digs;
      if ((b.out[k] || 0) >= capOf(b)) return 'full';
      const t = scan(state, b, r, (i) => state[k][i] > 0 && state._reach[i] && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'dig', kind: k };
    }
    case 'fisher': {
      if ((b.out.food || 0) >= capOf(b)) return 'full';
      const t = scan(state, b, r, (i, x, y) => state.terrain[i] === 0 && !state.bld[i] && state._reach[i] && nearWater(state, x, y) && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'fish' };
    }
    case 'hunter': {
      if ((b.out.food || 0) >= capOf(b)) return 'full';
      const tr = (x, y) => inMap(x, y) && state.tree[idx(x, y)] === 1;
      const t = scan(state, b, r, (i, x, y) => state.tree[i] === 1 && state._reach[i] && tr(x + 1, y) + tr(x - 1, y) + tr(x, y + 1) + tr(x, y - 1) >= 3 && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'hunt' };
    }
    case 'forester': {
      const t = scan(state, b, r, (i, x, y) => freeGrass(state, i) && clearAround(state, x, y) && free(i));
      return t < 0 ? 'nores' : { tile: t, act: 'plant' };
    }
  }
  return 'ok';
}

function finishAct(state, s, t) {
  const i = t.tile;
  switch (t.act) {
    case 'chop': if (state.tree[i] === 1) { state.tree[i] = 0; s.carry = 'log'; } break;
    case 'mine': if (state.rock[i] > 0) { state.rock[i]--; s.carry = 'stone'; } break;
    case 'dig': { const k = t.kind || 'ore'; if (state[k][i] > 0) { state[k][i]--; s.carry = k; } break; }
    case 'harvest': if (state.field[i] >= 100) { state.field[i] = 1; s.carry = 'grain'; } break;
    case 'fish': case 'hunt': s.carry = 'food'; break;
    case 'sow': if (freeGrass(state, i)) state.field[i] = 1; break;
    case 'plant': if (freeGrass(state, i)) state.tree[i] = SAPLING_TIME; break;
  }
}

function updateWork(state, s, dt) {
  const b = getB(state, s.bid), t = s.task;
  if (!b) { s.bid = 0; s.task = null; s.inside = false; return; }
  const home = idx(b.x, b.y);
  if (t.ph === 'idle') {
    s.inside = true;
    t.w -= dt;
    if (t.w > 0) return;
    const pr = B[b.type].proc;
    if (pr) {
      if (pr.out && (b.out[pr.out] || 0) >= capOf(b)) { b.st = 'full'; t.w = 1; }
      else if ((b.inp[pr.in] || 0) > 0) { b.st = 'ok'; t.ph = 'proc'; t.w = pr.time * speedOf(b); }
      else { b.st = 'noinput'; t.w = 0.5; }
      return;
    }
    const job = chooseWork(state, b, s);
    if (typeof job === 'string') { b.st = job; t.w = 1.5; return; }
    const path = findPath(state, home, job.tile);
    if (!path) { b.st = 'nores'; t.w = 2; return; }
    b.st = 'ok'; t.ph = 'go'; t.tile = job.tile; t.act = job.act; t.kind = job.kind; s.path = path; s.inside = false;
  } else if (t.ph === 'proc') {
    t.w -= dt;
    if (B[b.type].cheer) state.cheer = Math.max(state.cheer || 0, state.time + 1);
    if (t.w <= 0) { const pr = B[b.type].proc; b.inp[pr.in]--; if (pr.out) b.out[pr.out] = (b.out[pr.out] || 0) + pr.n; t.ph = 'idle'; t.w = 0.3; }
  } else if (t.ph === 'go') {
    if (step(state, s, dt)) { t.ph = 'act'; t.w = ACT_TIME[t.act] * speedOf(b) * (t.act === 'fish' && seasonOf(state) === 3 ? 1.6 : 1); }
  } else if (t.ph === 'act') {
    t.w -= dt;
    if (t.w <= 0) { finishAct(state, s, t); s.path = findPath(state, tileOf(s), home) || []; t.ph = 'back'; }
  } else if (t.ph === 'back') {
    if (step(state, s, dt)) {
      if (s.carry) { b.out[s.carry] = (b.out[s.carry] || 0) + 1; s.carry = null; }
      t.ph = 'idle'; t.w = 0.6; t.tile = -1; s.inside = true;
    }
  }
}

// ---------- transport i budowa ----------
function cancelCarry(state, s) {
  const t = s.task, src = getB(state, t.from), dst = getB(state, t.to);
  if (t.ph === 'toSrc' && src) src.res[t.g] = Math.max(0, (src.res[t.g] || 0) - 1);
  if (dst && !t.noinc) dst.inc[t.g] = Math.max(0, (dst.inc[t.g] || 0) - 1);
  s.task = null; s.wait = 0.3;
}
function updateCarry(state, s, dt) {
  const t = s.task;
  if (t.ph === 'toSrc') {
    const src = getB(state, t.from), dst = getB(state, t.to);
    if (!src || !dst) return cancelCarry(state, s);
    if (!step(state, s, dt)) return;
    if ((src.out[t.g] || 0) <= 0) return cancelCarry(state, s);
    src.out[t.g]--; src.res[t.g] = Math.max(0, (src.res[t.g] || 0) - 1);
    if (!isStore(src) && isStore(dst)) countProd(state, t.g);
    s.carry = t.g; t.ph = 'toDst';
    s.path = findPath(state, tileOf(s), idx(dst.x, dst.y)) || [];
  } else {
    let dst = getB(state, t.to);
    if (!dst) {
      dst = hqOf(state); t.to = dst.id; t.noinc = true;
      s.path = findPath(state, tileOf(s), idx(dst.x, dst.y)) || [];
    }
    if (!step(state, s, dt)) return;
    const g = t.g;
    if (!t.noinc) dst.inc[g] = Math.max(0, (dst.inc[g] || 0) - 1);
    if (!dst.built) dst.del[g] = (dst.del[g] || 0) + 1;
    else if (dst.upg && g in (upgCostOf(dst) || {}) && (dst.del[g] || 0) < upgCostOf(dst)[g]) dst.del[g] = (dst.del[g] || 0) + 1;
    else if (B[dst.type].proc && g === B[dst.type].proc.in) dst.inp[g] = (dst.inp[g] || 0) + 1;
    else dst.out[g] = (dst.out[g] || 0) + 1;
    s.carry = null; s.task = null; s.wait = 0.2;
  }
}
// kolejność obsadzania budynków pracownikami: najpierw to, bez czego osada staje
const STAFF_ORDER = ['woodcutter', 'sawmill', 'fisher', 'hunter', 'quarry', 'farm', 'mill', 'bakery', 'mine', 'smithy', 'ranch', 'butcher', 'goldmine', 'mint', 'brewery', 'tavern', 'forester'];
const matsDone = (b) => Object.entries((b.built ? upgCostOf(b) : B[b.type].cost) || {}).every(([g, n]) => (b.del[g] || 0) >= n);
const underWork = (b) => !b.built || !!b.upg;   // budowa albo ulepszanie

/** Zleca ulepszenie budynku na poziom 2. Materiały przyniosą tragarze. */
export function canUpgrade(b, state) { return b.built && !b.upg && !!upgCostOf(b, !!(state ? state.tech.arch : TECH.arch)); }
/** Odkrywa wynalazek za punkty wiedzy. */
export const canResearch = (state, id) => !!TECHS[id] && !state.tech[id] && state.know >= TECHS[id].c;
export function research(state, id) {
  if (!canResearch(state, id)) return false;
  state.know -= TECHS[id].c; state.tech[id] = 1;
  return true;
}
export function startUpgrade(state, b) {
  if (!canUpgrade(b, state)) return false;
  b.upg = true; b.prog = 0; b.del = {};
  return true;
}

function updateBuild(state, s, dt, ev) {
  const t = s.task, b = getB(state, t.b);
  if (!b || !underWork(b)) { s.task = null; s.wait = 0.3; return; }
  if (t.ph === 'go') { if (step(state, s, dt)) t.ph = 'do'; return; }
  b.prog += dt / BUILD_TIME;
  if (b.prog >= 1) {
    const up = b.built;
    if (up) { b.lvl = (b.lvl || 1) + 1; b.upg = false; } else b.built = true;
    b.builder = 0; b.prog = 1; b.del = {};
    s.task = null; s.wait = 0.3;
    ev.push({ k: up ? 'upgraded' : 'built', type: b.type, lvl: b.lvl || 1 });
  }
}

function assign(state) {
  const idle = state.settlers.filter(s => !s.bid && (!s.task || s.task.k === 'wander') && !s.carry);
  if (!idle.length) return;
  const take = (x, y) => {
    let bi = 0, bd = Infinity;
    idle.forEach((s, i) => { const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; bi = i; } });
    return idle.splice(bi, 1)[0];
  };
  const send = (s, to) => { const p = findPath(state, tileOf(s), to); if (!p) { idle.push(s); return false; } s.path = p; s.inside = false; return true; };
  const hq = hqOf(state);

  // 1. budowniczowie
  for (const b of state.buildings) {
    if (!idle.length) return;
    if (!underWork(b) || !matsDone(b)) continue;
    if (b.builder && state.settlers.some(s => s.id === b.builder && s.task && s.task.k === 'build' && s.task.b === b.id)) continue;
    const s = take(b.x, b.y);
    if (send(s, idx(b.x, b.y))) { s.task = { k: 'build', b: b.id, ph: 'go' }; b.builder = s.id; }
  }
  // 2. dostawy do budów i budynków przetwórczych
  const KEY = ['sawmill', 'woodcutter', 'quarry'];   // bez nich osada staje, więc dostają materiały pierwsze
  const order = [...state.buildings].sort((x, y) => (y.built ? -1 : KEY.indexOf(y.type)) - (x.built ? -1 : KEY.indexOf(x.type)));
  for (const b of order) {
    const reqs = [];
    if (underWork(b)) { const c = (b.built ? upgCostOf(b) : B[b.type].cost) || {}; for (const g in c) reqs.push([g, c[g] - (b.del[g] || 0)]); }
    const pr = B[b.type].proc;
    if (b.built && pr && !b.paused) reqs.push([pr.in, PROC_IN - (b.inp[pr.in] || 0)]);
    for (const [g, want] of reqs) {
      let need = want - (b.inc[g] || 0);
      while (need > 0) {
        if (!idle.length) return;
        let src = null, sd = Infinity;
        for (const o of state.buildings) {
          if (o === b || !o.built || (o.out[g] || 0) - (o.res[g] || 0) <= 0) continue;
          const d = Math.hypot(o.x - b.x, o.y - b.y);
          if (d < sd) { sd = d; src = o; }
        }
        if (!src) break;
        const s = take(src.x, src.y);
        if (!send(s, idx(src.x, src.y))) break;
        s.task = { k: 'carry', g, from: src.id, to: b.id, ph: 'toSrc' };
        src.res[g] = (src.res[g] || 0) + 1; b.inc[g] = (b.inc[g] || 0) + 1;
        need--;
      }
    }
  }
  // 3. pracownicy (na każdych czterech pracowników zostaje przynajmniej jeden tragarz)
  const rank = (b) => { const i = STAFF_ORDER.indexOf(b.type); return i < 0 ? STAFF_ORDER.length : i; };
  const vacant = state.buildings.filter(b => b.built && B[b.type].worker && !b.worker && !b.paused).sort((x, y) => rank(x) - rank(y));
  for (const b of vacant) {
    const workers = state.settlers.filter(s => s.bid).length, rest = state.settlers.length - workers;
    if (rest - 1 < Math.max(1, Math.ceil((workers + 1) / 4))) {
      // brakuje ludzi: ważniejszy budynek przejmuje pracownika od najmniej ważnego
      const donor = state.buildings.filter(o => o.worker && rank(o) > rank(b)).sort((x, y) => rank(y) - rank(x))[0];
      if (donor) releaseWorker(state, donor);
      break;
    }
    if (!idle.length) return;
    const s = take(b.x, b.y);
    if (send(s, idx(b.x, b.y))) { s.bid = b.id; b.worker = s.id; s.task = { k: 'gotoWork' }; }
  }
  // 4. zwożenie towarów do magazynu: najpierw żywność, potem tam, gdzie zalega najwięcej
  const jobs = [];
  for (const b of state.buildings) {
    if (!b.built || B[b.type].store) continue;
    for (const g in b.out) {
      const avail = (b.out[g] || 0) - (b.res[g] || 0);
      if (avail > 0) jobs.push({ b, g, avail, pri: avail + (g === 'food' ? 10 : 0) });
    }
  }
  while (jobs.length && idle.length) {
    jobs.sort((x, y) => y.pri - x.pri);
    const j = jobs[0], s = take(j.b.x, j.b.y);
    if (!send(s, idx(j.b.x, j.b.y))) { jobs.shift(); continue; }
    let to = hq, td = Infinity;
    for (const o of state.buildings) if (isStore(o)) { const d = Math.hypot(o.x - j.b.x, o.y - j.b.y); if (d < td) { td = d; to = o; } }
    s.task = { k: 'carry', g: j.g, from: j.b.id, to: to.id, ph: 'toSrc', noinc: true };
    j.b.res[j.g] = (j.b.res[j.g] || 0) + 1;
    j.pri--;
    if (--j.avail <= 0) jobs.shift();
  }
}

// ---------- główny krok ----------
function everySecond(state, ev) {
  const { tree, field } = state;
  // pory roku: wiosną las rośnie szybciej, latem zboże, zimą pola stoją, a ryby biorą gorzej
  const se = seasonOf(state);
  if (state.season !== se) { if (state.season != null) ev.push({ k: 'season', s: se }); state.season = se; state.wwarn = false; }
  if (se === 2 && !state.wwarn && state.time % SEASON_LEN >= SEASON_LEN - 40) { state.wwarn = true; ev.push({ k: 'winterSoon' }); }
  const fg = (se === 3 ? 0 : se === 1 ? FIELD_GROW * 1.25 : FIELD_GROW) * (TECH.crops ? 1.3 : 1), tg = se === 0 ? 2 : 1;
  for (let i = 0; i < N; i++) {
    if (tree[i] > 1) tree[i] = Math.max(1, tree[i] - tg);
    if (fg && field[i] > 0 && field[i] < 100) field[i] = Math.min(100, field[i] + fg);
  }
  updateOrders(state, ev);
  updateTrips(state, ev);
  updateNeighbours(state);
  if (state.stat && state.time - state.stat.t0 >= STAT_WIN) state.stat = { t0: state.time, cur: {}, prev: state.stat.cur };
  updateEvents(state, ev);
  scheduleRaids(state, ev);
  updateScenario(state, ev);
  // las sam się powoli rozrasta (zimą nie)
  for (let k = 0; k < (se === 3 ? 0 : 12); k++) {
    const x = 1 + Math.floor(rnd(state) * (W - 2)), y = 1 + Math.floor(rnd(state) * (H - 2)), i = idx(x, y);
    if (!freeGrass(state, i) || !clearAround(state, x, y)) continue;
    if ((tree[i - 1] === 1 || tree[i + 1] === 1 || tree[i - W] === 1 || tree[i + W] === 1) && rnd(state) < 0.25) tree[i] = SAPLING_TIME;
  }
  // jedzenie i przyrost ludności
  const hq = hqOf(state), pop = state.settlers.length;
  state.eat += pop / EAT_PERIOD * (TECH.herbs ? 0.8 : 1);
  state.know = Math.min(KNOW_MAX, state.know + Math.min(3, state.buildings.filter(b => b.built && B[b.type].school).length) / 15);
  while (state.eat >= 1) {
    state.eat--;
    if (takeStock(state, 'food')) state.hungry = false;
    else { if (!state.hungry) ev.push({ k: 'hungry' }); state.hungry = true; }
  }
  // nowi przychodzą tylko tam, gdzie jest praca: liczymy osadników bez zajęcia (wygładzone)
  const idleNow = state.settlers.reduce((a, s) => a + (!s.bid && (!s.task || s.task.k === 'wander') ? 1 : 0), 0);
  state.idle = state.idle == null ? idleNow : state.idle * 0.95 + idleNow * 0.05;
  if (++state.grow >= GROW_PERIOD - (state.cheer > state.time ? 7 : 0) - Math.min(CHARM_MAX, charmOf(state))) {
    state.grow = 0;
    if (pop < housingOf(state) && !state.hungry && stock(state, 'food') >= 2 && !tooIdle(state)) {
      takeStock(state, 'food');
      addSettler(state, hq.x + 0.5, hq.y + 0.5);
      ev.push({ k: 'born' });
    }
  }
  // koło ratunkowe: bez desek i bez działającego drwala z tartakiem osadnicy zbierają deski sami, powoli
  if (stock(state, 'plank') === 0 && !(has(state, 'sawmill') && has(state, 'woodcutter'))) {
    state.aid = (state.aid || 0) + 1;
    if (state.aid >= 20) { state.aid = 0; hq.out.plank = 1; }
  } else state.aid = 0;
  // cele
  for (const g of GOALS) {
    if (state.done[g.t] || !g.f(state)) continue;
    state.done[g.t] = 1;
    ev.push({ k: 'goal', t: g.t, last: nextGoal(state) === GOALS.length });
  }
  state.goal = nextGoal(state);
}

export function tick(state, dt, ev = []) {
  TECH = state.tech;
  state.time += dt;
  for (const s of state.settlers) {
    const t = s.task;
    if (!t) {
      s.wait -= dt;
      if (s.wait <= 0 && !s.bid) {
        const hq = hqOf(state);
        const x = hq.x + Math.floor(rnd(state) * 5) - 2, y = hq.y + Math.floor(rnd(state) * 5) - 2;
        const p = inMap(x, y) && !state.bld[idx(x, y)] ? findPath(state, tileOf(s), idx(x, y)) : null;
        if (p && p.length) { s.path = p; s.task = { k: 'wander' }; s.inside = false; } else s.wait = 2;
      }
      continue;
    }
    switch (t.k) {
      case 'wander': if (step(state, s, dt)) { s.task = null; s.wait = 2 + rnd(state) * 5; } break;
      case 'gotoWork':
        if (!getB(state, s.bid)) { s.bid = 0; s.task = null; break; }
        if (step(state, s, dt)) { s.task = { k: 'work', ph: 'idle', w: 0.5, tile: -1 }; s.inside = true; }
        break;
      case 'work': updateWork(state, s, dt); break;
      case 'carry': updateCarry(state, s, dt); break;
      case 'build': updateBuild(state, s, dt, ev); break;
    }
  }
  updateRaiders(state, dt, ev);
  state.asg += dt;
  if (state.asg >= 0.5) { state.asg = 0; assign(state); }
  state.sec += dt;
  while (state.sec >= 1) { state.sec -= 1; everySecond(state, ev); }
  return ev;
}
