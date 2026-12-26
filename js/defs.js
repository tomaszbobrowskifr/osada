// Definicje towarów i budynków.
export const GOODS = ['log', 'plank', 'stone', 'grain', 'flour', 'food', 'ore', 'tool'];
export const GOOD_NAMES = { log: 'pnie', plank: 'deski', stone: 'kamień', food: 'żywność', grain: 'zboże', flour: 'mąka', ore: 'ruda', tool: 'narzędzia' };

// Koszt ulepszenia budynku na poziom 2 (praca o 40% szybsza, dom mieści 7 osób).
export const UPG_COST = { tool: 3, plank: 4 };

export const B = {
  hq: { name: 'Magazyn główny', cost: {}, housing: 5, store: true, desc: 'Serce osady. Tu trafiają wszystkie towary.' },
  woodcutter: { name: 'Chata drwala', short: 'Drwal', cost: { plank: 2 }, radius: 6, worker: true, desc: 'Ścina drzewa w okolicy i daje pnie.' },
  forester: { name: 'Leśniczówka', short: 'Leśniczy', cost: { plank: 2 }, radius: 5, worker: true, desc: 'Sadzi nowe drzewa.' },
  sawmill: { name: 'Tartak', short: 'Tartak', cost: { plank: 3, stone: 2 }, worker: true, proc: { in: 'log', out: 'plank', time: 5, n: 1 }, desc: 'Przerabia pnie na deski.' },
  quarry: { name: 'Kamieniołom', short: 'Kamieniołom', cost: { plank: 3 }, radius: 6, worker: true, desc: 'Wydobywa kamień ze skał w okolicy.' },
  farm: { name: 'Farma', short: 'Farma', cost: { plank: 4, stone: 2 }, radius: 2, worker: true, desc: 'Zakłada pola wokół siebie i zbiera zboże.' },
  fisher: { name: 'Chata rybaka', short: 'Rybak', cost: { plank: 3 }, radius: 4, worker: true, desc: 'Łowi ryby z brzegu. Najprostsze źródło żywności.' },
  mill: { name: 'Młyn', short: 'Młyn', cost: { plank: 4, stone: 3 }, worker: true, proc: { in: 'grain', out: 'flour', time: 6, n: 1 }, desc: 'Miele zboże na mąkę.' },
  bakery: { name: 'Piekarnia', short: 'Piekarnia', cost: { plank: 3, stone: 4 }, worker: true, proc: { in: 'flour', out: 'food', time: 6, n: 2 }, desc: 'Piecze chleb: z jednej mąki dwie porcje żywności.' },
  mine: { name: 'Kopalnia rudy', short: 'Kopalnia', cost: { plank: 4, stone: 3 }, radius: 6, worker: true, desc: 'Wydobywa rudę ze złóż w okolicy.' },
  smithy: { name: 'Kuźnia', short: 'Kuźnia', cost: { plank: 3, stone: 5 }, worker: true, proc: { in: 'ore', out: 'tool', time: 14, n: 1 }, desc: 'Wykuwa z rudy narzędzia do ulepszania budynków.' },
  store: { name: 'Skład', short: 'Skład', cost: { plank: 6, stone: 4 }, store: true, desc: 'Dodatkowy magazyn. Tragarze noszą towary do najbliższego.' },
  market: { name: 'Targ', short: 'Targ', cost: { plank: 5, stone: 3 }, desc: 'Kupcy wymieniają towary: 4 sztuki za 1, narzędzie za 10.' },
  castle: { name: 'Zamek', short: 'Zamek', cost: { plank: 15, stone: 25 }, housing: 4, desc: 'Wielka budowla osady. Rozbudowuj ją etapami aż do czwartego.' },
  house: { name: 'Dom', short: 'Dom', cost: { plank: 3, stone: 2 }, housing: 4, desc: 'Miejsce dla 4 nowych osadników.' },
};

export const BUILD_ORDER = ['woodcutter', 'sawmill', 'quarry', 'house', 'fisher', 'forester', 'farm', 'mill', 'bakery', 'mine', 'smithy', 'store', 'market', 'castle'];

// Kolejne etapy rozbudowy zamku (z etapu 1 na 2, z 2 na 3, z 3 na 4).
export const CASTLE_UP = { 1: { plank: 25, stone: 40, tool: 4 }, 2: { plank: 35, stone: 60, tool: 8 }, 3: { plank: 40, stone: 80, tool: 12 } };
export const CASTLE_MAX = 4;

/** Koszt następnego ulepszenia budynku albo null, gdy dalej się nie da. */
export function upgCostOf(b) {
  const l = b.lvl || 1;
  if (b.type === 'castle') return CASTLE_UP[l] || null;
  if ((B[b.type].worker || b.type === 'house') && l < 2) return UPG_COST;
  return null;
}

// Handel na targu: ile sztuk trzeba oddać za jedną sztukę towaru.
export const tradeCost = (get) => (get === 'tool' ? 10 : 4);
