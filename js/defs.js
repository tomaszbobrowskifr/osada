// Definicje towarów i budynków.
export const GOODS = ['log', 'plank', 'stone', 'food'];
export const GOOD_NAMES = { log: 'pnie', plank: 'deski', stone: 'kamień', food: 'żywność' };

export const B = {
  hq: { name: 'Magazyn główny', cost: {}, housing: 5, desc: 'Serce osady. Tu trafiają wszystkie towary.' },
  woodcutter: { name: 'Chata drwala', short: 'Drwal', cost: { plank: 2 }, radius: 6, worker: true, desc: 'Ścina drzewa w okolicy i daje pnie.' },
  forester: { name: 'Leśniczówka', short: 'Leśniczy', cost: { plank: 2 }, radius: 5, worker: true, desc: 'Sadzi nowe drzewa.' },
  sawmill: { name: 'Tartak', short: 'Tartak', cost: { plank: 3, stone: 2 }, worker: true, desc: 'Przerabia pnie na deski.' },
  quarry: { name: 'Kamieniołom', short: 'Kamieniołom', cost: { plank: 3 }, radius: 6, worker: true, desc: 'Wydobywa kamień ze skał w okolicy.' },
  farm: { name: 'Farma', short: 'Farma', cost: { plank: 4, stone: 2 }, radius: 2, worker: true, desc: 'Zakłada pola wokół siebie i daje żywność.' },
  house: { name: 'Dom', short: 'Dom', cost: { plank: 3, stone: 2 }, housing: 4, desc: 'Miejsce dla 4 nowych osadników.' },
};

export const BUILD_ORDER = ['woodcutter', 'sawmill', 'quarry', 'farm', 'house', 'forester'];
