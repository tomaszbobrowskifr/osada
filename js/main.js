// Pętla gry, sterowanie dotykiem, interfejs i zapis.
import * as sim from './sim.js';
import { B, BUILD_ORDER, CATS, GOODS, GOOD_NAMES, upgCostOf, tradeCost, CASTLE_MAX, TECHS, KNOW_MAX, sizeOf, SYNERGY } from './defs.js';
import { render, drawBuilding, drawGood, T } from './render.js';

const SAVE_KEY = 'osada.save.v1', SLOTS = 3;
let slot = Math.min(SLOTS - 1, Math.max(0, +localStorage.getItem('osada.slot') || 0));
const keyOf = (n) => (n ? `${SAVE_KEY}.s${n}` : SAVE_KEY);
const $ = (id) => document.getElementById(id);
const canvas = $('c'), ctx = canvas.getContext('2d');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let state;
const cam = { x: 0, y: 0, z: 1.4 };
const ui = { tool: null, selected: 0, anchor: -1, ghost: null, plan: null, night: localStorage.getItem('osada.night') !== '0' };
let speed = 1, vw = 0, vh = 0;

// ---------- zapis ----------
function save() { try { localStorage.setItem(keyOf(slot), sim.serialize(state)); } catch (e) { /* brak miejsca: gra toczy się dalej */ } }
function load() {
  try { const s = localStorage.getItem(keyOf(slot)); if (s) return sim.deserialize(s); } catch (e) { console.warn(e); }
  return null;
}
function start(s) {
  state = s;
  const hq = sim.hqOf(state);
  cam.x = (hq.x + 0.5) * T; cam.y = (hq.y + 0.5) * T;
  ui.tool = null; ui.selected = 0; ui.anchor = -1; ui.ghost = null; ui.plan = null;
  refreshAll();
}

// ---------- ikony ----------
function icon(draw, w, h, cls) {
  const c = el('canvas', cls); c.width = w * 3; c.height = h * 3;
  const g = c.getContext('2d'); g.scale(3, 3); draw(g);
  return c;
}
const goodIcon = (g, s = 20) => icon((c) => drawGood(c, g, s / 2, s / 2, s), s, s);

// ---------- pasek zasobów ----------
const resEls = {};
for (const g of ['plank', 'stone', 'food', 'tool', 'pop']) {
  const r = el('div', 'r'); r.append(goodIcon(g), (resEls[g] = el('span', null, '0')));
  resEls[g + 'Box'] = r; $('res').append(r);
}
function refreshHud() {
  const o = {};
  for (const g of ['plank', 'stone', 'food', 'tool']) resEls[g].textContent = o[g] = sim.stock(state, g);
  resEls.pop.textContent = `${state.settlers.length}/${sim.housingOf(state)}`;
  resEls.foodBox.classList.toggle('low', state.hungry || (o.food || 0) < 3);
  const sc = !state.scenDone && sim.SCENARIOS[state.scen];
  const left = sc && sc.limit ? Math.max(0, Math.ceil(sc.limit - state.time)) : 0;
  const g = sc ? { t: sc.goal + (sc.limit ? ` (zostało ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')})` : state.scen === 'siege' ? ` (${state.cleanRaids || 0}/4)` : '') } : sim.GOALS[state.goal];
  const goal = $('goal');
  if (g) { if (goal.dataset.t !== g.t) { goal.dataset.t = g.t; goal.replaceChildren(el('small', null, sc ? 'Scenariusz' : 'Cel'), g.t); } }
  else if (goal.dataset.t !== '') { goal.dataset.t = ''; goal.replaceChildren(); }
  $('season').textContent = `${sim.SEASONS[sim.seasonOf(state)]}\nrok ${Math.floor(state.time / 600) + 1}`;
  const evn = state.event, ech = $('event');
  ech.hidden = !evn;
  if (evn) {
    const left = Math.max(0, Math.ceil(evn.until - state.time));
    if (ech.dataset.sig !== evn.id) { ech.dataset.sig = evn.id; ech.replaceChildren(sim.EVENTS[evn.id].t, el('small')); }
    ech.lastChild.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }
  const o2 = state.order, chip = $('order');
  chip.hidden = !o2;
  if (o2) {
    const left = Math.max(0, Math.ceil(o2.until - state.time)), sig = `${o2.g}${o2.n}`;
    if (chip.dataset.sig !== sig) { chip.dataset.sig = sig; chip.replaceChildren(`Zlecenie: ${o2.n} ×`, goodIcon(o2.g, 18), el('small')); }
    chip.lastChild.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    chip.classList.toggle('ready', sim.canFillOrder(state));
  }
}

// ---------- dźwięki ----------
let actx = null, soundOn = localStorage.getItem('osada.sound') !== '0';
const SFX = {
  place: [[330, 0.07], [440, 0.1]], built: [[523, 0.09], [659, 0.09], [784, 0.16]], goal: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.25]],
  error: [[196, 0.14]], coin: [[988, 0.06], [1319, 0.16]], season: [[440, 0.16], [554, 0.22]],
};
function unlockSound() {
  if (!soundOn) return;
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { /* bez dźwięku */ }
}
document.addEventListener('pointerdown', unlockSound);
function sfx(name) {
  if (!soundOn || !actx || actx.state !== 'running') return;
  let t = actx.currentTime;
  for (const [f, d] of SFX[name]) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
    t += d * 0.85;
  }
}

// ---------- pasek budowania ----------
const toolBtns = {};
function addTool(key, name, drawIcon, cost) {
  const b = el('button');
  b.append(icon(drawIcon, 46, 40, 'ic'), el('div', 'nm', name));
  const c = el('div', 'cost');
  for (const g in cost || {}) { const s = el('span'); s.append(String(cost[g]), goodIcon(g, 13)); c.append(s); }
  b.append(c);
  b.onclick = () => setTool(ui.tool === key ? null : key);
  toolBtns[key] = b; $('bar').append(b);
}
addTool('road', 'Droga', (c) => {
  c.fillStyle = '#9c7d4c'; c.beginPath(); c.roundRect(4, 13, 38, 16, 8); c.fill();
  c.fillStyle = '#d3b27a'; c.beginPath(); c.roundRect(5.5, 14.5, 35, 13, 6.5); c.fill();
});
for (const t of BUILD_ORDER) addTool(t, B[t].short, (c) => drawBuilding(c, t, 23, 37, t === 'castle' ? 26 : 32, 0, t === 'castle' ? 4 : 1), B[t].cost);
// zakładki z rodzajami budynków
let cat = 0;
function setCat(i) {
  cat = i;
  [...$('tabs').children].forEach((b, k) => b.classList.toggle('on', k === i));
  for (const t of BUILD_ORDER) toolBtns[t].hidden = !CATS[i].types.includes(t);
  $('bar').scrollLeft = 0;
}
CATS.forEach((c, i) => { const b = el('button', null, c.name); b.onclick = () => setCat(i); $('tabs').append(b); });
addTool('remove', 'Wyburz', (c) => {
  c.strokeStyle = '#b5483a'; c.lineWidth = 5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(14, 11); c.lineTo(32, 29); c.moveTo(32, 11); c.lineTo(14, 29); c.stroke();
});

setCat(0);

function setTool(t) {
  ui.moving = 0;
  ui.tool = t; ui.anchor = -1; ui.ghost = null; ui.plan = null;
  if (t) select(0);
  for (const k in toolBtns) toolBtns[k].classList.toggle('on', k === t);
  updateHint();
}
// Pasek nad dolnym menu: podpowiedź albo pytanie o potwierdzenie budowy.
function updateHint() {
  const hint = $('hint'), t = ui.tool;
  hint.hidden = !t;
  if (!t) return;
  const mk = (text, fn, cls) => { const b = el('button', cls, text); b.onclick = fn; return b; };
  if (ui.ghost) {
    hint.replaceChildren(`${B[t].name}: ${ui.moving ? 'przenieść' : 'postawić'} tutaj?`,
      mk(ui.moving ? 'Przenieś' : 'Postaw', () => {
        const g = ui.ghost, mv = ui.moving && sim.getB(state, ui.moving);
        const b = mv ? (sim.moveBuilding(state, mv, g.x, g.y).ok ? mv : null) : sim.place(state, g.type, g.x, g.y);
        setTool(null); if (b) { select(b.id); sfx('place'); }
      }, 'yes'),
      mk('Anuluj', () => setTool(null)));
  } else if (ui.plan) {
    const bc = sim.bridgeCost(state, ui.plan);
    hint.replaceChildren(bc ? `Zbudować drogę z mostem za ${bc} desek?` : 'Zbudować tę drogę?',
      mk('Zbuduj', () => { const p = ui.plan; if (sim.placeRoad(state, p[0], p[p.length - 1]) === -2) { sfx('error'); return toast(`Na most potrzeba ${bc} desek w magazynie`); } sfx('place'); ui.anchor = p[p.length - 1]; ui.plan = null; updateHint(); }, 'yes'),
      mk('Anuluj', () => { ui.plan = null; ui.anchor = -1; updateHint(); }));
  } else {
    const text = t === 'road' ? (ui.anchor < 0 ? 'Stuknij początek drogi' : 'Stuknij koniec drogi')
      : t === 'remove' ? 'Stuknij budynek lub drogę do usunięcia'
      : ui.moving ? `Stuknij nowe miejsce: ${B[t].name}` : `Stuknij miejsce: ${B[t].name}${sizeOf(t)[0] * sizeOf(t)[1] > 1 ? ` (zajmuje ${sizeOf(t)[0]} × ${sizeOf(t)[1]} pola)` : ''}`;
    hint.replaceChildren(text, mk('Gotowe', () => setTool(null)));
  }
}

// ---------- komunikaty ----------
let toastTimer = 0;
function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
function handleEvents(ev) {
  for (const e of ev) {
    if (e.k === 'built' || e.k === 'upgraded') sfx('built');
    else if (e.k === 'goal') sfx('goal');
    else if (e.k === 'season' || e.k === 'order') sfx('season');
    if (e.k === 'season') toast(['Nadeszła wiosna: las rośnie szybciej.', 'Nadeszło lato: zboże rośnie szybciej.', 'Nadeszła jesień.', 'Nadeszła zima: pola nie rosną, ryby biorą gorzej.'][e.s], 3500);
    else if (e.k === 'winterSoon') toast('Zbliża się zima. Zadbaj o zapas żywności.', 4000);
    else if (e.k === 'order') toast('Kupcy mają nowe zlecenie.', 3000);
    else if (e.k === 'event') { sfx('season'); toast(`Wydarzenie: ${sim.EVENTS[e.id].t}. Stuknij niebieską plakietkę pod celem.`, 4500); }
    else if (e.k === 'luck') { sfx('coin'); toast({ harvest: 'Urodzaj! Zboże na polach podrosło.', find: 'Osadnicy znaleźli 3 bryłki złota.', driftwood: 'Woda wyrzuciła na brzeg 8 pni.' }[e.id], 4000); }
    else if (e.k === 'scenWin' || e.k === 'scenLost') {
      const sc = sim.SCENARIOS[e.id], win = e.k === 'scenWin';
      if (win) { const d = JSON.parse(localStorage.getItem('osada.scen') || '{}'); d[e.id] = 1; localStorage.setItem('osada.scen', JSON.stringify(d)); }
      sfx(win ? 'goal' : 'error');
      const c = el('div', 'col'); c.append(btn('Gram dalej', closeModal));
      modal(el('h2', null, win ? 'Scenariusz ukończony!' : 'Czas minął'), el('p', null, win ? `„${sc.n}”: cel osiągnięty. Czas gry: ${Math.ceil(state.time / 60)} min. Osada zostaje i możesz ją rozwijać dalej.` : `„${sc.n}”: nie udało się zdążyć. Możesz grać dalej albo zacząć scenariusz od nowa.`), c);
    }
    else if (e.k === 'raidSoon') { sfx('error'); toast('Zwiadowcy widzieli rabusiów! Napad za niecałą minutę.', 5000); }
    else if (e.k === 'raid') { sfx('error'); toast(`Rabusie nadchodzą (${e.n})! Idą do magazynu.`, 5000); }
    else if (e.k === 'raidEnd') { sfx(e.stolen > 0 ? 'error' : 'goal'); toast(e.stolen > 0 ? `Rabusie ukradli ${e.stolen} towarów${e.beaten ? `, ${e.beaten} przepędzono` : ''}. Postaw wieżę przy magazynie.` : 'Napad odparty! Nic nie zginęło.', 5000); }
    else if (e.k === 'trip') { sfx('coin'); toast(`Łódź wróciła z wyprawy: ${e.n} × ${GOOD_NAMES[e.g]}.`, 4000); }
    else if (e.k === 'orderGone') toast('Zlecenie kupców wygasło.');
    if (e.k === 'built') toast(`Gotowe: ${B[e.type].name}`);
    else if (e.k === 'upgraded') toast(e.type !== 'castle' ? `Ulepszono: ${B[e.type].name}` : e.lvl >= CASTLE_MAX ? 'Zamek ukończony! Osada stała się grodem.' : `Zamek: ukończono etap ${e.lvl} z ${CASTLE_MAX}`, 4000);
    else if (e.k === 'hungry') toast('Brakuje żywności! Osadnicy pracują wolniej.', 3500);
    else if (e.k === 'goal') toast(e.last ? 'Wszystkie cele osiągnięte. Osada kwitnie!' : `Cel osiągnięty: ${e.t}`, 3500);
  }
}

// ---------- panel budynku ----------
function statusOf(b) {
  const d = B[b.type];
  if (!b.built) {
    const miss = Object.entries(d.cost).filter(([g, n]) => (b.del[g] || 0) < n).map(([g, n]) => `${GOOD_NAMES[g]} ${b.del[g] || 0}/${n}`);
    if (miss.length) return [`Budowa: czeka na ${miss.join(', ')}`, false];
    if (b.prog > 0) return [`Budowa trwa (${Math.round(b.prog * 100)}%)`, false];
    return ['Budowa: czeka na budowniczego', false];
  }
  if (b.upg) {
    const miss = Object.entries(upgCostOf(b) || {}).filter(([g, n]) => (b.del[g] || 0) < n).map(([g, n]) => `${GOOD_NAMES[g]} ${b.del[g] || 0}/${n}`);
    return [miss.length ? `Ulepszanie: czeka na ${miss.join(', ')}` : b.prog > 0 ? `Ulepszanie trwa (${Math.round(b.prog * 100)}%)` : 'Ulepszanie: czeka na budowniczego', false];
  }
  if (b.type === 'store') return ['Przyjmuje towary', false];
  if (b.type === 'market') return ['Kupcy czekają na wymianę', false];
  if (b.type === 'castle') return [`Etap ${b.lvl || 1} z ${CASTLE_MAX}. Mieszka tu do ${4 * (b.lvl || 1)} osadników.`, false];
  if (b.type === 'hq') {
    const pop = state.settlers.length, cap = sim.housingOf(state);
    const why = pop >= cap ? 'Brak wolnych miejsc: postaw dom, a przybędą nowi.'
      : state.hungry || sim.stock(state, 'food') < 2 ? 'Za mało żywności, nowi osadnicy nie przybywają.'
      : sim.tooIdle(state) ? 'Zbyt wielu osadników nie ma zajęcia, więc nowi nie przybywają. Postaw warsztaty albo zleć budowę.'
      : 'Nowi osadnicy przybywają co pewien czas.';
    return [`Osadnicy: ${pop} z ${cap} miejsc. ${why}`, false];
  }
  if (b.type === 'house') return [`Mieszka tu do ${(b.lvl === 3 ? 10 : b.lvl === 2 ? 7 : 4) + (b.cf || 0)} osadników. ${b.cf > 0 ? `Wygoda +${b.cf}: ozdoby lub karczma w pobliżu.` : b.cf < 0 ? 'Hałas −1: w pobliżu stoi głośny warsztat.' : 'Ozdoba lub karczma w pobliżu doda miejsc (do +2), a głośny warsztat je odbierze.'}`, false];
  if (d.port) { const left = Math.max(0, Math.ceil((b.trip || 0) - state.time)); return [b.trip ? `Łódź na wyprawie, wróci za ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Łódź czeka przy pomoście', false]; }
  if (d.school) return [`Wiedza: ${Math.floor(state.know)} z ${KNOW_MAX}. Stuknij „Nauka”, żeby odkrywać wynalazki.`, false];
  if (d.guard) return ['Straż czuwa. Przepędza rabusiów w zasięgu, po jednym naraz.', false];
  if (d.charm) return [`Ozdoba: +${d.charm} do uroku osady`, false];
  if (b.paused) return ['Praca wstrzymana', false];
  if (!b.worker) return ['Czeka na wolnego osadnika', true];
  if (b.st === 'nores') return [{ woodcutter: 'Brak dorosłych drzew w zasięgu', quarry: 'Brak skał w zasięgu', farm: 'Brak miejsca na pola', forester: 'Brak miejsca na sadzonki', fisher: 'Brak brzegu wody w zasięgu', hunter: 'Brak gęstego lasu w zasięgu', mine: 'Brak rudy w zasięgu', goldmine: 'Brak złota w zasięgu' }[b.type], true];
  if (b.st === 'full') return ['Pełno: czeka na odbiór towaru', false];
  if (b.st === 'noinput') return [`Czeka na: ${GOOD_NAMES[d.proc.in]}`, false];
  if (d.cheer && b.st === 'ok') return ['Goście piją piwo: osadnicy są zadowoleni', false];
  if (b.syn) return [`Pracuje szybciej: ${B[SYNERGY[b.type]].name.toLowerCase()} stoi w sąsiedztwie`, false];
  if (SYNERGY[b.type]) return [`Pracuje. Do 3 pól od budynku „${B[SYNERGY[b.type]].name}” pracowałby o 15% szybciej.`, false];
  return ['Pracuje', false];
}
function select(id) {
  ui.selected = id;
  $('info').hidden = !id;
  if (id) refreshInfo(true);
}
function refreshInfo(rebuild) {
  const b = ui.selected && sim.getB(state, ui.selected);
  const info = $('info');
  if (!b) { if (ui.selected) select(0); return; }
  const [text, warn] = statusOf(b);
  const stock = { ...b.out };
  for (const g in b.inp) stock[g] = (stock[g] || 0) + b.inp[g];
  const sig = text + JSON.stringify(stock) + !!b.paused + !!b.upg + b.lvl;
  if (!rebuild && info.dataset.sig === sig) return;
  info.dataset.sig = sig;
  const st = el('p', 'st' + (warn ? ' warn' : ''), text);
  const kids = [el('h3', null, B[b.type].name + (b.lvl >= 2 && b.type !== 'castle' ? ` (poziom ${b.lvl})` : '')), el('p', null, B[b.type].desc), st];
  if (b.built && b.type !== 'house' && b.type !== 'castle' && b.type !== 'market') {
    const row = el('div', 'stock');
    for (const g of GOODS) if (stock[g] > 0 || (B[b.type].store && g in stock)) { const s = el('span'); s.append(goodIcon(g, 18), String(stock[g])); row.append(s); }
    if (row.children.length) kids.push(row);
  }
  const row = el('div', 'row');
  if (b.type !== 'hq') {
    const del = el('button', 'danger', 'Wyburz');
    del.onclick = () => { if (confirm(`Wyburzyć: ${B[b.type].name}?`)) { sim.removeAt(state, b.x, b.y); select(0); } };
    row.append(del);
  }
  if (b.built && B[b.type].worker) {
    const p = el('button', null, b.paused ? 'Wznów pracę' : 'Wstrzymaj');
    p.onclick = () => { sim.setPaused(state, b, !b.paused); refreshInfo(true); };
    row.append(p);
  }
  if (b.built && b.type === 'market') { const tr = el('button', 'up', 'Handluj'); tr.onclick = () => showTrade(); row.append(tr); }
  if (b.built && B[b.type].port && !b.trip) {
    const ok = sim.canSendTrip(state, b), tr = el('button', ok ? 'up' : 'off', 'Wyślij wyprawę (10 żywności, 4 deski)');
    tr.onclick = () => { if (sim.sendTrip(state, b)) { sfx('place'); toast('Łódź wypłynęła. Wróci za 2 minuty.'); refreshInfo(true); } else { sfx('error'); toast('Na wyprawę potrzeba 10 żywności i 4 desek'); } };
    row.append(tr);
  }
  if (b.built && B[b.type].school) { const rs = el('button', 'up', 'Nauka'); rs.onclick = () => showResearch(); row.append(rs); }
  if (sim.canUpgrade(b, state)) {
    const u = el('button', 'up');
    const uc = upgCostOf(b, !!state.tech.arch);
    u.append(b.type === 'castle' ? 'Rozbuduj ' : 'Ulepsz ');
    for (const g in uc) u.append(String(uc[g]), goodIcon(g, 16));
    u.onclick = () => { sim.startUpgrade(state, b); refreshInfo(true); };
    row.append(u);
  }
  if (b.built && b.type !== 'hq' && !b.upg) { const mv = el('button', null, 'Przenieś'); mv.onclick = () => { const id = b.id; setTool(b.type); ui.moving = id; updateHint(); }; row.append(mv); }
  const close = el('button', null, 'Zamknij'); close.onclick = () => select(0);
  row.append(close); kids.push(row);
  info.replaceChildren(...kids);
}

// ---------- stuknięcie w mapę ----------
function screenToTile(sx, sy) {
  const wx = cam.x + (sx - vw / 2) / cam.z, wy = cam.y + (sy - vh / 2) / cam.z;
  return [Math.floor(wx / T), Math.floor(wy / T)];
}
function tap(sx, sy) {
  const [x, y] = screenToTile(sx, sy);
  if (!sim.inMap(x, y)) return;
  const i = sim.idx(x, y), t = ui.tool;
  if (t === 'road') {
    if (!sim.canRoadTile(state, i)) return toast('Tu nie da się poprowadzić drogi');
    if (ui.anchor < 0) ui.anchor = i;
    else {
      const p = sim.planRoad(state, ui.anchor, i);
      if (!p) return toast('Nie da się połączyć tych miejsc drogą');
      ui.plan = p;
    }
    updateHint();
  } else if (t === 'remove') {
    const id = state.bld[i];
    if (id) {
      const b = sim.getB(state, id);
      if (b.type === 'hq') return toast('Magazynu głównego nie można wyburzyć');
      if (!confirm(`Wyburzyć: ${B[b.type].name}?`)) return;
    }
    const r = sim.removeAt(state, x, y);
    if (!r) toast('Tu nie ma nic do usunięcia');
    else if (r === 'needed') { sfx('error'); toast('Ten most to jedyne dojście do budynków lub osadników'); }
  } else if (t) {
    const r = ui.moving ? sim.canMove(state, sim.getB(state, ui.moving), x, y) : sim.canPlace(state, t, x, y);
    if (!r.ok) { sfx('error'); return toast(r.why); }
    const mvb = ui.moving && sim.getB(state, ui.moving);
    ui.ghost = { type: t, x, y, size: mvb ? [mvb.w || 1, mvb.h || 1] : null };
    updateHint();
  } else {
    select(state.bld[i] || 0);
  }
}

// ---------- kamera i dotyk ----------
function clampCam() {
  cam.z = Math.min(3.2, Math.max(0.45, cam.z));
  cam.x = Math.min(sim.W * T, Math.max(0, cam.x));
  cam.y = Math.min(sim.H * T, Math.max(0, cam.y));
}
function zoomAt(sx, sy, f) {
  const wx = cam.x + (sx - vw / 2) / cam.z, wy = cam.y + (sy - vh / 2) / cam.z;
  cam.z = Math.min(3.2, Math.max(0.45, cam.z * f));
  cam.x = wx - (sx - vw / 2) / cam.z; cam.y = wy - (sy - vh / 2) / cam.z;
  clampCam();
}
const pts = new Map();
let moved = false, pinch = 0, downAt = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  if (pts.size === 1) { moved = false; downAt = performance.now(); }
  else { moved = true; pinch = 0; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size === 1) {
    if (!moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 9) moved = true;
    if (moved) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); }
  } else if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (pinch) zoomAt(mx, my, d / pinch);
    cam.x -= dx / 2 / cam.z; cam.y -= dy / 2 / cam.z; clampCam();
    pinch = d;
  }
});
const up = (e) => {
  const p = pts.get(e.pointerId);
  if (!p) return;
  pts.delete(e.pointerId);
  pinch = 0;
  if (e.type === 'pointerup' && pts.size === 0 && !moved && performance.now() - downAt < 600) tap(p.x, p.y);
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  vw = window.innerWidth; vh = window.innerHeight;
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

// ---------- prędkość i menu ----------
const SPEEDS = [1, 2, 3, 0];
function setSpeed(v) { speed = v; $('speed').textContent = v ? v + '×' : '❚❚'; }
$('speed').onclick = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);

function modal(...kids) { $('sheet').replaceChildren(...kids); $('modal').hidden = false; $('sheet').scrollTop = 0; }
function closeModal() { $('modal').hidden = true; }
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });
const btn = (text, fn, cls) => { const b = el('button', cls, text); b.onclick = fn; return b; };
function html(tag, markup) { const e = el(tag); e.innerHTML = markup; return e; }

function showHelp() {
  const start = el('div', 'col'); start.append(btn('Zaczynamy', closeModal));
  modal(
    el('h2', null, 'Witaj w Osadzie'),
    html('ul', `
      <li><b>Mapa:</b> przesuwaj jednym palcem, przybliżaj dwoma.</li>
      <li><b>Budowanie:</b> wybierz budynek z dolnego paska, stuknij miejsce na mapie i potwierdź. Osadnicy sami przyniosą materiały i go postawią.</li>
      <li><b>Drogi:</b> są darmowe, a osadnicy chodzą po nich szybciej. Stuknij początek, potem koniec.</li>
      <li><b>Drewno:</b> drwal ścina drzewa, tartak robi z pni deski. Leśniczy sadzi nowy las.</li>
      <li><b>Żywność:</b> na początek rybak nad wodą. Później farma zbiera zboże, młyn miele je na mąkę, a piekarnia piecze chleb.</li>
      <li><b>Ludzie:</b> nowi osadnicy sami przybywają do magazynu, gdy w domach jest wolne miejsce i nie brakuje żywności. Każdy budynek produkcyjny potrzebuje jednego pracownika, reszta nosi towary.</li>
      <li><b>Ruda i narzędzia:</b> kopalnia wydobywa rudę ze złóż (ciemne skały z rudymi plamkami), kuźnia robi z niej narzędzia. Narzędziami ulepszysz budynek: stuknij go i wybierz „Ulepsz”. Ulepszony pracuje szybciej, a dom mieści 7 osób.</li>
      <li><b>Skład:</b> dodatkowy magazyn. Postaw go daleko od głównego, a tragarze będą mieli bliżej.</li>
      <li><b>Mięso:</b> hodowla karmi świnie zbożem, rzeźnia robi z jednej trzy porcje żywności.</li>
      <li><b>Piwo:</b> browar warzy je ze zboża. Karczma z zapasem piwa sprawia, że osadnicy chodzą szybciej, a nowi przybywają częściej.</li>
      <li><b>Złoto:</b> kopalnia złota przy złożu (jasne skały ze złotymi plamkami) i mennica dają monety.</li>
      <li><b>Targ:</b> wymienia nadwyżki: 4 sztuki dowolnego towaru za 1 inną, narzędzie za 10. Za monetę kupisz 1 towar, za 3 monety narzędzie.</li>
      <li><b>Zamek:</b> wielka budowla na koniec. Stawiasz go raz i rozbudowujesz w czterech etapach.</li>
      <li><b>Myśliwy:</b> poluje w gęstym lesie, także zimą. Nie stawiaj go tam, gdzie drwal wycina drzewa.</li>
      <li><b>Przystań:</b> stoi przy wodzie. Za 10 żywności i 4 deski łódź płynie na wyprawę i po 2 minutach przywozi losowy ładunek: kamień, rudę, złoto, monety, narzędzia i inne.</li>
      <li><b>Mosty:</b> drogę można poprowadzić przez wodę. Każde pole mostu kosztuje 2 deski. Most otwiera dostęp do wysp i drugiego brzegu.</li>
      <li><b>Ozdoby:</b> studnia, klomb i pomnik dodają osadzie uroku. Im więcej uroku (do 8), tym częściej przybywają nowi osadnicy.</li>
      <li><b>Praca i nowi osadnicy:</b> nowi przychodzą, gdy jest wolne miejsce, żywność i praca. Jeśli więcej niż co piąty osadnik nie ma zajęcia, nikt nowy nie przybędzie, dopóki nie postawisz warsztatów albo nie zlecisz budowy.</li>
      <li><b>Rozmiary:</b> większe budynki (magazyn, zamek, tartak, skład, farma, targ, karczma i inne) zajmują 2 pola albo 2 × 2. Budynki postawione przed tą zmianą zostają na jednym polu.</li>
      <li><b>Sąsiedztwo:</b> dom mieści więcej osadników, gdy do 3 pól od niego stoi ozdoba lub karczma (do +2), a mniej, gdy stoi tam głośny warsztat: tartak, kamieniołom, kopalnia, kuźnia, rzeźnia, mennica, koszary. Warsztat do 3 pól od swojego dostawcy (tartak przy drwalu, młyn przy farmie, piekarnia przy młynie, kuźnia przy kopalni itd.) pracuje o 15% szybciej.</li>
      <li><b>Dymki nad budynkami:</b> przekreślona ikona to brak (osadnika albo surowca w zasięgu), pomarańczowa obwódka to czekanie na dostawę, zielona to pełny budynek czekający na odbiór. Stuknij cel u góry, żeby zobaczyć, czego do niego brakuje.</li>
      <li><b>Scenariusze:</b> w menu „Nowa gra” są cztery wyzwania z własnym celem: archipelag, długa zima, kupiecka fortuna i oblężenie.</li>
      <li><b>Przenoszenie:</b> stuknij budynek i „Przenieś”, potem nowe miejsce. Budynek zachowuje poziom i zapasy, a przenosiny nic nie kosztują.</li>
      <li><b>Zapisy gry:</b> w menu są trzy osobne osady, między którymi można się przełączać.</li>
      <li><b>Dzień i noc:</b> pod koniec każdej doby na chwilę zapada zmrok i w oknach zapalają się światła. To tylko ozdoba; noc można wyłączyć w menu.</li>
      <li><b>Szkoła i nauka:</b> szkoła gromadzi wiedzę (do 40 punktów). Stuknij szkołę i „Nauka”, żeby odkryć wynalazek, np. szybszych osadników albo trzeci poziom budynków.</li>
      <li><b>Trzeci poziom:</b> po odkryciu architektury budynki i domy z poziomu 2 można ulepszyć jeszcze raz za 5 narzędzi, 6 desek i 2 monety. Dom mieści wtedy 10 osadników.</li>
      <li><b>Rabusie:</b> gdy osada ma 12 osadników, co kilka minut przychodzą rabusie. Nikogo nie krzywdzą i niczego nie niszczą: biorą po kilka towarów z magazynu i uciekają. Wieża strażnicza i koszary przepędzają tych, którzy wejdą w zasięg, a odebrany łup wraca. Każda straż mierzy naraz w jednego rabusia, a banda rośnie razem z osadą, więc większa osada potrzebuje kilku wież. Rabusiów można wyłączyć w menu.</li>
      <li><b>Wydarzenia:</b> co kilka minut coś się dzieje: wędrowcy proszą o gościnę, kowal oferuje narzędzia albo po prostu dopisuje szczęście. Propozycje widać na niebieskiej plakietce pod celem; można odmówić.</li>
      <li><b>Zlecenia kupców:</b> gdy stoi targ, kupcy co jakiś czas proszą o partię towaru i płacą monetami. Zlecenie widać pod celem.</li>
      <li><b>Pory roku:</b> zmieniają się co 2,5 minuty. Zimą pola nie rosną, a ryby biorą gorzej, więc zrób zapas żywności.</li>
      <li><b>Minimapa:</b> w prawym górnym rogu. Stuknij ją, żeby przeskoczyć w inne miejsce.</li>
      <li><b>Zapasy:</b> stuknij pasek u góry, żeby zobaczyć wszystkie towary.</li>
      <li><b>Brakuje rąk do pracy?</b> Stuknij budynek i wybierz „Wstrzymaj”, a jego pracownik zacznie nosić towary. Żółty wykrzyknik znaczy, że budynek czeka na pracownika.</li>
      <li><b>Czerwony wykrzyknik</b> nad budynkiem oznacza kłopot. Stuknij budynek, żeby zobaczyć jaki.</li>
    </ul>`),
    el('p', null, 'Gra zapisuje się sama na tym telefonie. W menu możesz też wyeksportować zapis do pliku.'),
    start,
  );
}
function showGoals() {
  const ol = el('ol');
  sim.GOALS.forEach((g, i) => ol.append(el('li', state.done[g.t] ? 'done' : i === state.goal ? 'cur' : null, g.t)));
  const c = el('div', 'col'); c.append(btn('Wróć', showMenu, 'ghost'));
  modal(el('h2', null, 'Cele'), ol, c);
}
function showMenu() {
  const sp = el('div', 'speed');
  for (const v of [0, 1, 2, 3]) sp.append(btn(v ? v + '×' : 'Pauza', () => { setSpeed(v); showMenu(); }, speed === v ? 'on' : null));
  const c = el('div', 'col');
  c.append(
    btn('Cele', showGoals),
    btn('Jak grać', showHelp),
    btn(`Rabusie: ${state.peace ? 'wyłączeni' : 'włączeni'}`, () => { sim.setPeace(state, !state.peace); save(); showMenu(); }),
    btn(`Noc: ${ui.night ? 'włączona' : 'wyłączona'}`, () => { ui.night = !ui.night; localStorage.setItem('osada.night', ui.night ? '1' : '0'); showMenu(); }),
    btn(`Dźwięk: ${soundOn ? 'włączony' : 'wyłączony'}`, () => { soundOn = !soundOn; localStorage.setItem('osada.sound', soundOn ? '1' : '0'); unlockSound(); showMenu(); }),
    btn('Zapisy gry (3 osady)', showSlots),
    btn('Eksportuj zapis do pliku', exportSave),
    btn('Wczytaj zapis z pliku', () => $('file').click()),
    btn('Nowa gra', showNewGame, 'danger'),
    btn('Wróć do gry', closeModal, 'ghost'),
  );
  modal(el('h2', null, 'Osada'), el('p', null, 'Prędkość gry'), sp, c);
}
function showSlots() {
  save();
  const c = el('div', 'col');
  for (let n = 0; n < SLOTS; n++) {
    let info = 'pusta';
    try { const raw = localStorage.getItem(keyOf(n)); if (raw) { const s = JSON.parse(raw); info = `rok ${Math.floor(s.time / 600) + 1}, ${s.settlers.length} osadników, mapa ${s.w || 48}`; } } catch (e) { info = 'uszkodzony zapis'; }
    const cur = n === slot;
    c.append(btn(`Osada ${n + 1}: ${info}${cur ? ' (grasz teraz)' : ''}`, () => {
      if (cur) return closeModal();
      save(); slot = n; localStorage.setItem('osada.slot', String(n));
      const s = load();
      start(s || sim.newGame()); save(); closeModal(); toast(s ? `Wczytano osadę ${n + 1}` : `Założono nową osadę ${n + 1}`);
    }, cur ? 'yes' : null));
    if (!cur && info !== 'pusta') c.append(btn(`Usuń osadę ${n + 1}`, () => { if (confirm(`Usunąć osadę ${n + 1} na zawsze?`)) { localStorage.removeItem(keyOf(n)); showSlots(); } }, 'danger'));
  }
  c.append(btn('Wróć', showMenu, 'ghost'));
  modal(el('h2', null, 'Zapisy gry'), el('p', null, 'Trzy osobne osady. Każda zapisuje się sama; przełączenie niczego nie kasuje. „Nowa gra” i wczytanie z pliku zastępują tylko osadę, w którą właśnie grasz.'), c);
}
function showScenarios() {
  const c = el('div', 'col'), done = JSON.parse(localStorage.getItem('osada.scen') || '{}');
  for (const id in sim.SCENARIOS) {
    const sc = sim.SCENARIOS[id];
    c.append(btn(`${sc.n}${done[id] ? ' (ukończony)' : ''}`, () => {
      if (!confirm(`Zacząć scenariusz „${sc.n}”? Osada, w którą teraz grasz, zostanie zastąpiona.`)) return;
      start(sim.newGame(undefined, undefined, id)); save(); closeModal(); toast(`Scenariusz: ${sc.goal}`, 4000);
    }, done[id] ? 'ghost' : null), el('p', 'small', sc.d));
  }
  c.append(btn('Wróć', showNewGame, 'ghost'));
  modal(el('h2', null, 'Scenariusze'), el('p', null, 'Gotowe wyzwania z własnym celem. Scenariusz zastępuje bieżącą osadę, więc najlepiej zacznij go w wolnym zapisie (menu, „Zapisy gry”).'), c);
}
function showNewGame() {
  const c = el('div', 'col');
  const names = ['Mała mapa', 'Średnia mapa', 'Duża mapa'];
  sim.MAP_SIZES.forEach((size, i) => c.append(btn(`${names[i]} (${size} × ${size})`, () => {
    if (!confirm('Zacząć nową grę? Obecna osada zostanie usunięta.')) return;
    start(sim.newGame(undefined, size)); save(); closeModal(); toast('Nowa osada założona');
  })));
  c.append(btn('Scenariusze', showScenarios), btn('Wróć', showMenu, 'ghost'));
  modal(el('h2', null, 'Nowa gra'), el('p', null, 'Wybierz wielkość mapy. Obecna osada zostanie zastąpiona, więc w razie czego najpierw wyeksportuj zapis.'), c);
}
$('menuBtn').onclick = showMenu;
function showEvent() {
  const e = state.event;
  if (!e) return;
  const d = sim.EVENTS[e.id], ok = sim.canAcceptEvent(state);
  const cost = Object.entries(d.cost).map(([g, n]) => `${n} × ${GOOD_NAMES[g]}`).join(', ');
  const done = { wanderers: 'Wędrowcy zostali w osadzie.', smith: 'Kowal zostawił 2 narzędzia.', mason: 'Kamieniarz zostawił 12 kamieni.', feast: 'Święto trwa! Osadnicy są zadowoleni.' }[e.id];
  const go = btn(`${d.yes} (${cost})`, () => { if (sim.resolveEvent(state, true)) { sfx('coin'); refreshHud(); closeModal(); toast(done, 3500); } }, ok ? 'yes' : 'off');
  go.disabled = !ok;
  const c = el('div', 'col'); c.append(go, btn('Odmów', () => { sim.resolveEvent(state, false); refreshHud(); closeModal(); }, 'ghost'), btn('Zdecyduję później', closeModal, 'ghost'));
  modal(el('h2', null, d.t), el('p', null, d.d), el('p', null, `Koszt: ${cost}. ${ok ? '' : 'Na razie cię nie stać. '}Propozycja wygasa sama, bez kary.`), c);
}
$('event').onclick = showEvent;
function showResearch() {
  const list = el('div', 'col');
  for (const id in TECHS) {
    const t = TECHS[id], have = state.tech[id], ok = sim.canResearch(state, id);
    const b = btn(have ? `${t.n}: odkryte` : `${t.n} (${t.c} wiedzy)`, () => { if (sim.research(state, id)) { sfx('goal'); toast(`Odkryto: ${t.n}`); showResearch(); } }, have ? 'ghost' : ok ? 'yes' : 'off');
    b.disabled = !ok;
    list.append(b, el('p', 'small', t.d));
  }
  list.append(btn('Zamknij', closeModal));
  const n = state.buildings.filter(b => b.built && B[b.type].school).length;
  modal(el('h2', null, 'Nauka'), el('p', null, `Wiedza: ${Math.floor(state.know)} z ${KNOW_MAX}. ${n ? `Szkoły: ${n}, punkt co ${Math.round(15 / Math.min(3, n))} s.` : 'Bez szkoły wiedza nie rośnie.'}`), list);
}
function showGoalHint() {
  const sc = !state.scenDone && sim.SCENARIOS[state.scen], g = sim.GOALS[state.goal];
  const kids = [el('h2', null, sc ? sc.goal : g ? g.t : 'Wszystkie cele osiągnięte')];
  if (sc) kids.push(el('p', null, sc.d));
  else if (g) for (const t of g.b || []) {
    const d = B[t], cat = CATS.find(c => c.types.includes(t)), [w, h] = sizeOf(t);
    const cost = Object.entries(d.cost).map(([k, n]) => `${GOOD_NAMES[k]} ${Math.min(n, sim.stock(state, k))}/${n}`).join(', ');
    const has = state.buildings.find(b => b.type === t);
    kids.push(el('h3', null, d.name), el('p', null, d.desc),
      el('p', null, has ? (has.built ? 'Już stoi.' : `W budowie: ${statusOf(has)[0]}.`) : `Zakładka „${cat ? cat.name : ''}”. Zajmuje ${w} × ${h} ${w * h > 1 ? 'pola' : 'pole'}. Masz na to: ${cost}.`));
  }
  if (!sc && g && !(g.b || []).length) kids.push(el('p', null, 'Ten cel zalicza się sam, gdy osada spełni warunek. Stan zapasów i osadników zobaczysz po stuknięciu paska u góry.'));
  const c = el('div', 'col'); c.append(btn('Wszystkie cele', showGoals, 'ghost'), btn('Zamknij', closeModal));
  kids.push(c); modal(...kids);
}
$('goal').onclick = showGoalHint;
function showOrder() {
  const o = state.order;
  if (!o) return;
  const have = sim.stock(state, o.g), ok = sim.canFillOrder(state);
  const go = btn(`Oddaj ${o.n} × ${GOOD_NAMES[o.g]}`, () => { if (sim.fillOrder(state)) { sfx('coin'); refreshHud(); closeModal(); toast(`Kupcy zapłacili ${o.coin} monet.`); } }, ok ? 'yes' : 'off');
  go.disabled = !ok;
  const c = el('div', 'col'); c.append(go, btn('Zamknij', closeModal, 'ghost'));
  modal(el('h2', null, 'Zlecenie kupców'),
    el('p', null, `Kupcy proszą o ${o.n} × ${GOOD_NAMES[o.g]} i zapłacą ${o.coin} monet. Za monety kupisz na targu dowolny towar.`),
    el('p', null, `Masz: ${have}. ${ok ? 'Możesz oddać towar.' : 'Jeszcze za mało.'} Zlecenie wygasa samo, bez kary.`), c);
}
$('order').onclick = showOrder;
function showStock() {
  const workers = state.settlers.filter(s => s.bid).length, busy = state.settlers.filter(s => !s.bid && s.task && s.task.k !== 'wander').length;
  const people = el('p', null, `Osadnicy: ${state.settlers.length}. Pracownicy: ${workers}, noszą lub budują: ${busy}, wolni: ${state.settlers.length - workers - busy}.`);
  const charm = sim.charmOf(state);
  people.append(` Urok osady: ${charm}${charm >= sim.CHARM_MAX ? ' (najwyższy)' : ''}. Im większy, tym częściej przybywają nowi osadnicy.`);
  const trouble = state.buildings.filter(b => b.built && B[b.type].worker && !b.paused && (!b.worker || b.st === 'nores'));
  const tl = el('div', 'col');
  if (trouble.length) tl.append(el('p', null, 'Budynki z kłopotem (stuknij, żeby zobaczyć):'));
  for (const b of trouble.slice(0, 6)) tl.append(btn(`${B[b.type].name}: ${statusOf(b)[0]}`, () => { cam.x = (b.x + 0.5) * T; cam.y = (b.y + 0.5) * T; closeModal(); setTool(null); select(b.id); }, 'ghost'));
  const list = el('div', 'stocklist');
  for (const g of GOODS) { const r = el('div'); r.append(goodIcon(g, 22), GOOD_NAMES[g][0].toUpperCase() + GOOD_NAMES[g].slice(1), el('i', null, sim.prodRate(state, g) ? `+${sim.prodRate(state, g)}` : ''), el('b', null, String(sim.stock(state, g)))); list.append(r); }
  const c = el('div', 'col'); c.append(btn('Zamknij', closeModal));
  modal(el('h2', null, 'Zapasy i osadnicy'), people, tl, el('p', null, 'Towary łącznie we wszystkich magazynach. Zielona liczba to produkcja z ostatnich 5 minut.'), list, c);
}
$('res').onclick = showStock;

// ---------- handel na targu ----------
const tradeSel = { give: 'stone', get: 'plank' };
function showTrade() {
  const picker = (key, skip) => {
    const row = el('div', 'pick');
    for (const g of GOODS) {
      if (g === skip) continue;
      const b = el('button', tradeSel[key] === g ? 'on' : null);
      b.append(goodIcon(g, 24), el('small', null, String(sim.stock(state, g))));
      b.onclick = () => { tradeSel[key] = g; showTrade(); };
      row.append(b);
    }
    return row;
  };
  const { give, get } = tradeSel, n = tradeCost(get, give);
  const ok = sim.canTrade(state, give, get);
  const go = btn(`Wymień ${n} × ${GOOD_NAMES[give]} na 1 × ${GOOD_NAMES[get]}`, () => { if (sim.trade(state, give, get)) { sfx('coin'); refreshHud(); showTrade(); } }, ok ? 'yes' : 'off');
  go.disabled = !ok;
  const c = el('div', 'col'); c.append(go, btn('Zamknij', closeModal, 'ghost'));
  modal(el('h2', null, 'Targ'), el('p', null, 'Oddaję:'), picker('give', 'tool'), el('p', null, 'Dostaję:'), picker('get'),
    el('p', null, give === get ? 'Wybierz dwa różne towary.' : ok ? 'Liczby pod ikonami to Twoje zapasy.' : `Za mało: potrzeba ${n} × ${GOOD_NAMES[give]}.`), c);
}

// ---------- minimapa ----------
const mini = $('mini'), mctx = mini.getContext('2d');
let miniImg = null;
function drawMini() {
  const w = sim.W, h = sim.H;
  if (mini.width !== w) { mini.width = w; mini.height = h; }
  const img = mctx.createImageData(w, h), d = img.data;
  const winter = sim.seasonOf(state) === 3;
  const put = (i, r, g, b) => { d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; };
  for (let i = 0; i < w * h; i++) {
    if (state.terrain[i] === 1) state.road[i] ? put(i, 176, 138, 85) : put(i, 79, 147, 196);
    else if (state.bld[i]) put(i, 181, 72, 58);
    else if (state.road[i]) put(i, 211, 178, 122);
    else if (state.tree[i]) put(i, 47, 116, 70);
    else if (state.rock[i]) put(i, 150, 156, 162);
    else if (state.ore[i]) put(i, 217, 119, 43);
    else if (state.gold[i]) put(i, 255, 225, 60);
    else if (state.field[i]) put(i, 240, 197, 58);
    else if (winter) put(i, 236, 241, 244);
    else put(i, 132, 182, 92);
  }
  miniImg = img;
}
function paintMini() {
  if (!miniImg) return;
  mctx.putImageData(miniImg, 0, 0);
  mctx.fillStyle = '#ff2d2d'; for (const r of state.raiders) if (r.wait <= 0) mctx.fillRect(Math.floor(r.x) - 1, Math.floor(r.y) - 1, 3, 3);
  const x0 = (cam.x - vw / 2 / cam.z) / T, y0 = (cam.y - vh / 2 / cam.z) / T;
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1;
  mctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(vw / cam.z / T), Math.round(vh / cam.z / T));
}
mini.addEventListener('pointerdown', (e) => {
  const r = mini.getBoundingClientRect();
  cam.x = ((e.clientX - r.left) / r.width) * sim.W * T; cam.y = ((e.clientY - r.top) / r.height) * sim.H * T;
  clampCam(); paintMini();
});

async function exportSave() {
  save();
  const name = `osada-zapis-${new Date().toISOString().slice(0, 10)}.json`;
  const data = sim.serialize(state);
  try {
    const file = new File([data], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const s = sim.deserialize(await f.text());
    if (!confirm('Wczytać ten zapis? Obecna osada zostanie zastąpiona.')) return;
    start(s); save(); closeModal(); toast('Zapis wczytany');
  } catch (err) { alert('Tego pliku nie da się wczytać: to nie jest zapis Osady.'); }
});

// ---------- pętla ----------
const DT = 1 / 30;
let last = performance.now(), acc = 0, hudAt = 0, saveAt = 0, miniAt = 0;
function refreshAll() { refreshHud(); if (ui.selected) refreshInfo(true); setTool(ui.tool); }
function frame(now) {
  const real = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (speed && $('modal').hidden) {
    acc += real * speed;
    const ev = [];
    let n = 0;
    while (acc >= DT && n++ < 30) { sim.tick(state, DT, ev); acc -= DT; }
    if (acc > DT) acc = 0;
    if (ev.length) handleEvents(ev);
  }
  render(ctx, state, cam, vw, vh, ui, now);
  if (now - hudAt > 250) { hudAt = now; refreshHud(); if (ui.selected) refreshInfo(false); if (now - miniAt > 1000) { miniAt = now; drawMini(); } paintMini(); }
  if (now - saveAt > 10000) { saveAt = now; save(); }
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else last = performance.now(); });
window.addEventListener('pagehide', save);

resize();
const loaded = load();
start(loaded || sim.newGame());
if (!loaded) showHelp();
requestAnimationFrame(frame);
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
window.__osada = { get state() { return state; }, sim, cam, ui };
