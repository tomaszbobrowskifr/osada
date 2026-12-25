// Definicje towarów i budynków.
export const GOODS = ['log', 'plank', 'stone', 'grain', 'flour', 'food'];
export const GOOD_NAMES = { log: 'pnie', plank: 'deski', stone: 'kamień', food: 'żywność', grain: 'zboże', flour: 'mąka' };

export const B = {
  hq: { name: 'Magazyn główny', cost: {}, housing: 5, desc: 'Serce osady. Tu trafiają wszystkie towary.' },
  woodcutter: { name: 'Chata drwala', short: 'Drwal', cost: { plank: 2 }, radius: 6, worker: true, desc: 'Ścina drzewa w okolicy i daje pnie.' },
  forester: { name: 'Leśniczówka', short: 'Leśniczy', cost: { plank: 2 }, radius: 5, worker: true, desc: 'Sadzi nowe drzewa.' },
  sawmill: { name: 'Tartak', short: 'Tartak', cost: { plank: 3, stone: 2 }, worker: true, proc: { in: 'log', out: 'plank', time: 5, n: 1 }, desc: 'Przerabia pnie na deski.' },
  quarry: { name: 'Kamieniołom', short: 'Kamieniołom', cost: { plank: 3 }, radius: 6, worker: true, desc: 'Wydobywa kamień ze skał w okolicy.' },
  farm: { name: 'Farma', short: 'Farma', cost: { plank: 4, stone: 2 }, radius: 2, worker: true, desc: 'Zakłada pola wokół siebie i zbiera zboże.' },
  fisher: { name: 'Chata rybaka', short: 'Rybak', cost: { plank: 3 }, radius: 4, worker: true, desc: 'Łowi ryby z brzegu. Najprostsze źródło żywności.' },
  mill: { name: 'Młyn', short: 'Młyn', cost: { plank: 4, stone: 3 }, worker: true, proc: { in: 'grain', out: 'flour', time: 6, n: 1 }, desc: 'Miele zboże na mąkę.' },
  bakery: { name: 'Piekarnia', short: 'Piekarnia', cost: { plank: 3, stone: 4 }, worker: true, proc: { in: 'flour', out: 'food', time: 6, n: 2 }, desc: 'Piecze chleb: z jednej mąki dwie porcje żywności.' },
  house: { name: 'Dom', short: 'Dom', cost: { plank: 3, stone: 2 }, housing: 4, desc: 'Miejsce dla 4 nowych osadników.' },
};

export const BUILD_ORDER = ['woodcutter', 'sawmill', 'quarry', 'house', 'fisher', 'forester', 'farm', 'mill', 'bakery'];
