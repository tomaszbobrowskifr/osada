// Definicje towarów i budynków.
export const GOODS = ['log', 'plank', 'stone', 'grain', 'flour', 'food', 'pig', 'beer', 'ore', 'tool', 'gold', 'coin'];
export const GOOD_NAMES = { log: 'pnie', plank: 'deski', stone: 'kamień', food: 'żywność', grain: 'zboże', flour: 'mąka', ore: 'ruda', tool: 'narzędzia', pig: 'świnie', beer: 'piwo', gold: 'złoto', coin: 'monety' };

// Koszt ulepszenia budynku na poziom 2 (praca o 40% szybsza, dom mieści 7 osób).
export const UPG_COST = { tool: 3, plank: 4 };
export const UPG3_COST = { tool: 5, plank: 6, coin: 3 };
// Wynalazki: c to koszt w punktach wiedzy.
export const TECHS = {
  carts: { n: 'Wozy i taczki', d: 'Osadnicy chodzą o 15% szybciej.', c: 8 },
  crops: { n: 'Płodozmian', d: 'Zboże rośnie o 30% szybciej.', c: 8 },
  guard: { n: 'Musztra', d: 'Wieże i koszary przepędzają rabusiów o połowę szybciej.', c: 10 },
  craft: { n: 'Lepsze warsztaty', d: 'Wszystkie budynki pracują o 15% szybciej.', c: 12 },
  herbs: { n: 'Zielarstwo', d: 'Osadnicy jedzą o 20% mniej.', c: 12 },
  arch: { n: 'Architektura', d: 'Odblokowuje trzeci poziom budynków i domów.', c: 20 },
};
export const KNOW_MAX = 40;

export const B = {
  hq: { size: [2, 2], name: 'Magazyn główny', cost: {}, housing: 5, store: true, desc: 'Serce osady. Tu trafiają wszystkie towary.' },
  woodcutter: { name: 'Chata drwala', short: 'Drwal', cost: { plank: 2 }, radius: 6, worker: true, desc: 'Ścina drzewa w okolicy i daje pnie.' },
  forester: { name: 'Leśniczówka', short: 'Leśniczy', cost: { plank: 2 }, radius: 5, worker: true, desc: 'Sadzi nowe drzewa.' },
  sawmill: { size: [2, 1], name: 'Tartak', short: 'Tartak', cost: { plank: 3, stone: 2 }, worker: true, proc: { in: 'log', out: 'plank', time: 5, n: 1 }, desc: 'Przerabia pnie na deski.' },
  quarry: { name: 'Kamieniołom', short: 'Kamieniołom', cost: { plank: 3 }, radius: 6, worker: true, desc: 'Wydobywa kamień ze skał w okolicy.' },
  farm: { size: [2, 1], name: 'Farma', short: 'Farma', cost: { plank: 4, stone: 2 }, radius: 2, worker: true, desc: 'Zakłada pola wokół siebie i zbiera zboże.' },
  hunter: { name: 'Chata myśliwego', short: 'Myśliwy', cost: { plank: 3 }, radius: 5, worker: true, desc: 'Poluje w gęstym lesie. Daje żywność także zimą, ale potrzebuje dużo drzew w pobliżu.' },
  port: { size: [2, 1], name: 'Przystań', short: 'Przystań', cost: { plank: 6, stone: 2 }, port: true, desc: 'Stąd wysyłasz łódź na wyprawy. Wraca po 2 minutach z ładunkiem. Musi stać przy wodzie.' },
  fisher: { name: 'Chata rybaka', short: 'Rybak', cost: { plank: 3 }, radius: 4, worker: true, desc: 'Łowi ryby z brzegu. Najprostsze źródło żywności.' },
  mill: { name: 'Młyn', short: 'Młyn', cost: { plank: 4, stone: 3 }, worker: true, proc: { in: 'grain', out: 'flour', time: 6, n: 1 }, desc: 'Miele zboże na mąkę.' },
  bakery: { name: 'Piekarnia', short: 'Piekarnia', cost: { plank: 3, stone: 4 }, worker: true, proc: { in: 'flour', out: 'food', time: 6, n: 2 }, desc: 'Piecze chleb: z jednej mąki dwie porcje żywności.' },
  mine: { name: 'Kopalnia rudy', short: 'Kopalnia', cost: { plank: 4, stone: 3 }, radius: 6, worker: true, digs: 'ore', desc: 'Wydobywa rudę ze złóż w okolicy.' },
  smithy: { name: 'Kuźnia', short: 'Kuźnia', cost: { plank: 3, stone: 5 }, worker: true, proc: { in: 'ore', out: 'tool', time: 14, n: 1 }, desc: 'Wykuwa z rudy narzędzia do ulepszania budynków.' },
  store: { size: [2, 1], name: 'Skład', short: 'Skład', cost: { plank: 6, stone: 4 }, store: true, desc: 'Dodatkowy magazyn. Tragarze noszą towary do najbliższego.' },
  ranch: { size: [2, 1], name: 'Hodowla świń', short: 'Hodowla', cost: { plank: 4, stone: 2 }, worker: true, proc: { in: 'grain', out: 'pig', time: 12, n: 1 }, desc: 'Karmi świnie zbożem.' },
  butcher: { name: 'Rzeźnia', short: 'Rzeźnia', cost: { plank: 3, stone: 3 }, worker: true, proc: { in: 'pig', out: 'food', time: 6, n: 3 }, desc: 'Z jednej świni robi trzy porcje żywności.' },
  brewery: { size: [2, 1], name: 'Browar', short: 'Browar', cost: { plank: 4, stone: 4 }, worker: true, proc: { in: 'grain', out: 'beer', time: 10, n: 1 }, desc: 'Warzy piwo ze zboża.' },
  tavern: { size: [2, 1], name: 'Karczma', short: 'Karczma', cost: { plank: 6, stone: 4 }, worker: true, cheer: true, proc: { in: 'beer', out: null, time: 40, n: 0 }, desc: 'Dopóki ma piwo, osadnicy chodzą o 20% szybciej, a nowi przybywają częściej.' },
  goldmine: { name: 'Kopalnia złota', short: 'Złoto', cost: { plank: 5, stone: 4, tool: 2 }, radius: 6, worker: true, digs: 'gold', desc: 'Wydobywa złoto ze złóż w okolicy.' },
  mint: { size: [2, 1], name: 'Mennica', short: 'Mennica', cost: { plank: 4, stone: 6, tool: 2 }, worker: true, proc: { in: 'gold', out: 'coin', time: 16, n: 1 }, desc: 'Bije monety ze złota. Za monety kupisz na targu wszystko.' },
  market: { size: [2, 1], name: 'Targ', short: 'Targ', cost: { plank: 5, stone: 3 }, desc: 'Kupcy wymieniają towary: 4 sztuki za 1, narzędzie za 10. Za monetę dostaniesz 1 towar, za 3 monety narzędzie.' },
  castle: { size: [2, 2], name: 'Zamek', short: 'Zamek', cost: { plank: 25, stone: 35, coin: 5 }, housing: 4, desc: 'Wielka budowla osady. Rozbudowuj ją etapami aż do czwartego.' },
  school: { size: [2, 1], name: 'Szkoła', short: 'Szkoła', cost: { plank: 6, stone: 4, tool: 2 }, school: true, desc: 'Gromadzi wiedzę, za którą odkrywasz wynalazki. Do trzech szkół przyspiesza naukę.' },
  tower: { name: 'Wieża strażnicza', short: 'Wieża', cost: { plank: 4, stone: 5 }, radius: 5, guard: 2, desc: 'Strażnik przepędza rabusiów, którzy wejdą w zasięg, po jednym naraz. Postaw ją przy magazynie lub składzie; na dużą bandę trzeba kilku wież.' },
  barracks: { size: [2, 1], name: 'Koszary', short: 'Koszary', cost: { plank: 6, stone: 6, tool: 3 }, radius: 9, guard: 3.2, desc: 'Zbrojni bronią dużego obszaru i przepędzają rabusiów szybciej niż wieża.' },
  well: { name: 'Studnia', short: 'Studnia', cost: { stone: 3 }, charm: 1, desc: 'Ozdoba. Dodaje 1 punkt uroku osady.' },
  garden: { name: 'Klomb', short: 'Klomb', cost: { plank: 1 }, charm: 1, desc: 'Ozdoba. Dodaje 1 punkt uroku osady.' },
  statue: { name: 'Pomnik', short: 'Pomnik', cost: { stone: 6, coin: 2 }, charm: 3, desc: 'Ozdoba za kamień i monety. Dodaje 3 punkty uroku osady.' },
  house: { name: 'Dom', short: 'Dom', cost: { plank: 3, stone: 2 }, housing: 4, desc: 'Miejsce dla 4 nowych osadników.' },
};

export const BUILD_ORDER = ['woodcutter', 'sawmill', 'quarry', 'forester', 'house', 'store',
  'fisher', 'farm', 'mill', 'bakery', 'ranch', 'butcher', 'brewery', 'tavern',
  'mine', 'smithy', 'goldmine', 'mint', 'market', 'castle', 'well', 'garden', 'statue', 'hunter', 'port', 'tower', 'barracks', 'school'];
export const CATS = [
  { name: 'Podstawy', types: ['woodcutter', 'sawmill', 'quarry', 'forester', 'house', 'store'] },
  { name: 'Żywność', types: ['fisher', 'hunter', 'farm', 'mill', 'bakery', 'ranch', 'butcher', 'brewery', 'tavern'] },
  { name: 'Rzemiosło', types: ['mine', 'smithy', 'goldmine', 'mint', 'market', 'port', 'school'] },
  { name: 'Gród', types: ['tower', 'barracks', 'castle', 'well', 'garden', 'statue'] },
];

// Kolejne etapy rozbudowy zamku (z etapu 1 na 2, z 2 na 3, z 3 na 4).
export const CASTLE_UP = { 1: { plank: 30, stone: 50, tool: 5, coin: 8 }, 2: { plank: 40, stone: 70, tool: 9, coin: 14 }, 3: { plank: 50, stone: 90, tool: 14, coin: 22 } };
export const CASTLE_MAX = 4;

/** Koszt następnego ulepszenia budynku albo null, gdy dalej się nie da. */
export function upgCostOf(b, arch = false) {
  const l = b.lvl || 1;
  if (b.type === 'castle') return CASTLE_UP[l] || null;
  if (!(B[b.type].worker || b.type === 'house')) return null;
  if (l < 2) return UPG_COST;
  if (l === 2 && (arch || b.upg)) return UPG3_COST;
  return null;
}

// Handel na targu: ile sztuk trzeba oddać za jedną sztukę towaru.
export const tradeCost = (get, give) => (give === 'coin' ? (get === 'tool' ? 3 : 1) : get === 'tool' ? 10 : 4);

export const TRIP_COST = { food: 10, plank: 4 };
export const TRIP_TIME = 120;

/** Ile pól zajmuje budynek: [szerokość, wysokość]. Kotwica to lewe dolne pole (tam wchodzą osadnicy). */
export const sizeOf = (type) => B[type]?.size || [1, 1];
// Sąsiedztwo: hałaśliwe warsztaty psują wygodę domów, a warsztat obok swojego dostawcy pracuje szybciej.
export const NOISY = ['smithy', 'mine', 'goldmine', 'sawmill', 'quarry', 'butcher', 'barracks', 'mint'];
export const SYNERGY = { sawmill: 'woodcutter', mill: 'farm', bakery: 'mill', smithy: 'mine', butcher: 'ranch', mint: 'goldmine', tavern: 'brewery', brewery: 'farm', ranch: 'farm' };
export const NEAR = 3;
