// Automatyczny gracz do sprawdzania tempa i balansu: [SCEN=nazwa] node tools/bot.mjs [minuty] [ziarna...]
import * as sim from '../js/sim.js';
import { B, upgCostOf, TECHS } from '../js/defs.js';

const MIN = +(process.argv[2] || 90), SEEDS = process.argv.slice(3).map(Number);
if (!SEEDS.length) SEEDS.push(11, 22, 33, 44, 55);
const NEEDS = { woodcutter: 'tree', hunter: 'tree', quarry: 'rock', mine: 'ore', goldmine: 'gold', fisher: 'water', port: 'water' };
// kolejność budowy; kolejne domy i żywność bot dokłada sam według potrzeb
const ORDER = ['woodcutter', 'sawmill', 'quarry', 'house', 'fisher', 'forester', 'farm', 'house', 'mill', 'bakery', 'woodcutter', 'house',
  'mine', 'smithy', 'store', 'market', 'well', 'ranch', 'butcher', 'tower', 'farm', 'brewery', 'tavern', 'goldmine', 'mint', 'school', 'garden', 'port', 'castle', 'statue', 'barracks'];

const EXTRA = ['woodcutter', 'farm', 'quarry', 'mine', 'smithy', 'fisher', 'sawmill', 'hunter', 'ranch', 'bakery', 'mill', 'forester'];
function spot(s, type) {
  const hq = sim.hqOf(s), { W, H } = sim, need = NEEDS[type], r = B[type].radius || 3;
  let best = null, bs = -1e9;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const d = Math.hypot(x - hq.x, y - hq.y);
    if (d > 16 || !sim.canPlace(s, type, x, y).ok) continue;
    let res = 0;
    if (need) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (!sim.inMap(x + dx, y + dy)) continue;
      const i = sim.idx(x + dx, y + dy);
      res += need === 'tree' ? s.tree[i] === 1 : need === 'rock' ? s.rock[i] > 0 : need === 'ore' ? s.ore[i] > 0 : need === 'gold' ? s.gold[i] > 0 : s.terrain[i] === 1 ? 0.3 : 0;
    }
    if (need && res < 1) continue;
    const sc = (need ? Math.min(res, 12) * 2 : 0) - d * (need ? 0.6 : 1) - (d < 2.5 && !B[type].guard ? 5 : 0);
    if (sc > bs) { bs = sc; best = [x, y]; }
  }
  return best;
}
const count = (s, t) => s.buildings.filter(b => b.type === t).length;
const afford = (s, cost) => Object.entries(cost).every(([g, n]) => sim.stock(s, g) >= n);

function play(seed) {
  const SC = process.env.SCEN || null;
  const s = SC ? sim.newGame(seed, sim.SCENARIOS[SC].size, SC) : sim.newGame(seed), log = { goals: {}, hungry: 0, pop: [], idle: 0, samples: 0, built: {}, raids: [], stuck: [], castle: [] };
  let next = 0, lastBuild = 0, extra = 0;
  const built = {};
  for (let sec = 0; sec < MIN * 60; sec++) {
    const ev = [];
    for (let i = 0; i < 30; i++) sim.tick(s, 1 / 30, ev);
    for (const e of ev) {
      if (e.k === 'goal') log.goals[e.t] = sec;
      else if (e.k === 'raidEnd') log.raids.push(e.stolen);
      else if (e.k === 'scenWin' || e.k === 'scenLost') log.scen = `${e.k === 'scenWin' ? 'wygrana' : 'porażka'} w ${Math.round(sec / 60)} min`;
      else if (e.k === 'castle' || e.k === 'upgraded') { const c = s.buildings.find(b => b.type === 'castle'); if (c && c.lvl > (log.castle.length + 1)) log.castle.push(Math.round(sec / 60)); }
      else if (e.k === 'built') { built[e.type] = built[e.type] || sec; }
    }
    if (s.hungry) log.hungry++;
    if (sec % 300 === 0) log.pop.push(s.settlers.length);
    if (sec % 10 === 0) { log.samples++; log.idle += s.settlers.filter(x => !x.bid && (!x.task || x.task.k === 'wander')).length / s.settlers.length; }
    if (sec % 5) continue;
    if (s.event && sim.canAcceptEvent(s)) sim.resolveEvent(s, true);
    if (s.order && sim.canFillOrder(s) && sim.stock(s, s.order.g) > s.order.n + 15) sim.fillOrder(s);
    for (const id in TECHS) if (sim.canResearch(s, id)) { sim.research(s, id); break; }
    const port = s.buildings.find(b => b.type === 'port'); if (port && sim.stock(s, 'food') > 60 && sim.canSendTrip(s, port)) sim.sendTrip(s, port);
    const pending = s.buildings.filter(b => !b.built || b.upg).length;
    if (pending >= 2) continue;
    const pop = s.settlers.length, housing = sim.housingOf(s), food = sim.stock(s, 'food');
    let want = null;
    if (pop >= housing - 1 && count(s, 'house') < 14 && next > 3) want = 'house';
    else if (food < pop * 1.5 && next > 5 && sec - lastBuild > 120) want = count(s, 'fisher') < 3 ? 'fisher' : count(s, 'farm') <= count(s, 'bakery') * 2 ? 'farm' : 'bakery';
    else if (next < ORDER.length) { want = ORDER[next]; if (SC === 'trader' && (want === 'castle' || want === 'statue' || want === 'school')) { next++; continue; } if (SC === 'siege' && next >= 6 && count(s, 'tower') < (+process.env.TOWERS || 2 + (s.raids || 0))) { want = 'tower'; } }
    else {   // koniec listy: zamek ma pierwszeństwo, potem ozdoby, obrona, nowe warsztaty i ulepszenia
      const castle = s.buildings.find(b => b.type === 'castle'), cc = castle && castle.built && !castle.upg && upgCostOf(castle);
      if (cc && afford(s, cc)) { sim.startUpgrade(s, castle); continue; }
      const idle = s.settlers.filter(x => !x.bid && (!x.task || x.task.k === 'wander')).length;
      if (sim.charmOf(s) < 6) want = sim.stock(s, 'coin') >= 6 && count(s, 'statue') < 2 ? 'statue' : 'garden';
      else if (count(s, 'tower') < 1 + Math.floor(pop / 20)) want = 'tower';
      else if (idle > 4 && sec - lastBuild > 90) want = EXTRA[extra++ % EXTRA.length];
      else {
        const spare = cc ? (cc.tool || 0) + 3 : 0;
        const up = sim.stock(s, 'tool') >= spare + 3 && s.buildings.find(b => b.type !== 'castle' && sim.canUpgrade(b, s) && afford(s, upgCostOf(b, !!s.tech.arch)));
        if (up) sim.startUpgrade(s, up);
        continue;
      }
    }
    if (!afford(s, B[want].cost)) { if (sec - lastBuild > 600 && !log.stuck.some(x => x.startsWith(want + '@'))) log.stuck.push(`${want}@${Math.round(sec / 60)}m`); continue; }
    const p = spot(s, want);
    if (!p) { if (want === ORDER[next]) next++; continue; }
    sim.place(s, want, p[0], p[1]); lastBuild = sec;
    if (want === ORDER[next]) next++;
  }
  log.built = built; log.final = { pop: s.settlers.length, housing: sim.housingOf(s), food: sim.stock(s, 'food'), tool: sim.stock(s, 'tool'), coin: sim.stock(s, 'coin'), plank: sim.stock(s, 'plank'), stone: sim.stock(s, 'stone'), castle: (s.buildings.find(b => b.type === 'castle') || {}).lvl || 0, next, lvl2: s.buildings.filter(b => b.lvl >= 2 && b.type !== 'castle').length, tech: Object.keys(s.tech).length, done: Object.keys(s.done).length };
  return log;
}
const runs = SEEDS.map(play);
const med = (a) => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
console.log(`Gra ${MIN} min, ziarna: ${SEEDS.join(', ')}`);
console.log('\nCel: mediana minuty zaliczenia (ile gier z ' + runs.length + ')');
for (const g of sim.GOALS) { const ts = runs.map(r => r.goals[g.t]); const m = med(ts); console.log(`  ${m == null ? '  —' : String(Math.round(m / 60)).padStart(3)} min  (${ts.filter(x => x != null).length})  ${g.t}`); }
console.log('\nLudność co 5 min (mediana):', runs[0].pop.map((_, i) => med(runs.map(r => r.pop[i]))).join(' '));
console.log('Głód, % czasu:', runs.map(r => Math.round(100 * r.hungry / (MIN * 60))).join(' '));
console.log('Bezczynni osadnicy, średnio %:', runs.map(r => Math.round(100 * r.idle / r.samples)).join(' '));
console.log('Napady, skradzione:', runs.map(r => r.raids.join('/') || '-').join('  |  '));
console.log('Zastoje (brak surowców ponad 10 min):', runs.map(r => r.stuck.join(',') || '-').join('  |  '));
console.log('Etapy zamku (minuty):', runs.map(r => r.castle.join('/') || '-').join('  |  '));
if (process.env.SCEN) console.log('Scenariusz:', runs.map(r => r.scen || 'nierozstrzygnięty').join('  |  '));
console.log('Koniec:'); for (const r of runs) console.log('  ', JSON.stringify(r.final));
