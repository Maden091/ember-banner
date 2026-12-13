// Ember Banner — static game data: unit classes, terrain, and the three stands.
// v2: every keeper also carries an active Special on a cooldown, stages carry
// an objective, a par turn count and (later) a reinforcement wave.

export const COLS = 9;
export const ROWS = 7;

// Terrain codes used in the stage maps below.
//   .  meadow   plain ground
//   F  forest   costs 2 to enter, a unit standing in it takes 2 less damage
//   H  hill     costs 2 to enter, +1 attack and +1 range for ranged units on it
//   ~  river    impassable
//   #  ruins    impassable
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0 },
  F: { name: 'Pinewood', cost: 2, cover: 2 },
  H: { name: 'Hill', cost: 2, cover: 0, high: true },
  '~': { name: 'River', cost: Infinity, cover: 0 },
  '#': { name: 'Ruins', cost: Infinity, cover: 0 },
};

// Hero classes. minR/maxR are the attack range band in Manhattan distance.
// special: the active ability (S key / Special button), cd in own turns.
export const HEROES = [
  {
    id: 'bram', name: 'Bram', cls: 'Knight', hp: 27, atk: 8, def: 3, move: 3,
    minR: 1, maxR: 1, color: '#d9a441', dark: '#8a5f1d', glyph: 'shield',
    trait: 'Bulwark: adjacent allies take 1 less damage',
    blurb: 'Holds the line so the others do not have to.',
    special: {
      name: 'Shield Wall', cd: 3, target: 'self',
      text: 'Bram and adjacent allies take 3 less damage until your next turn.',
    },
  },
  {
    id: 'wren', name: 'Wren', cls: 'Archer', hp: 18, atk: 7, def: 1, move: 3,
    minR: 2, maxR: 3, color: '#7fae5a', dark: '#4a6b32', glyph: 'bow',
    trait: 'High ground: +1 range and +1 attack from a hill',
    blurb: 'Counts arrows the way misers count coins.',
    special: {
      name: 'Piercing Shot', cd: 3, target: 'foe', minR: 2, maxR: 4, bonus: 4,
      text: 'A shot at range 2–4 for +4 damage. It does not draw a counterattack.',
    },
  },
  {
    id: 'sella', name: 'Sella', cls: 'Ember Mage', hp: 17, atk: 9, def: 0, move: 3,
    minR: 1, maxR: 2, color: '#c8543c', dark: '#7e3122', glyph: 'flame',
    trait: 'Ember Nova: splash 3 damage to enemies beside her target',
    blurb: 'The banner burns because she asks it to.',
    special: {
      name: 'Kindled Nova', cd: 3, target: 'tile', maxR: 3, dmg: 6,
      text: 'Blast a tile within 3: every foe on or beside it takes 6 damage.',
    },
  },
  {
    id: 'tobin', name: 'Tobin', cls: 'Field Cleric', hp: 22, atk: 5, def: 1, move: 3,
    minR: 1, maxR: 1, heal: 9, color: '#e8ddc4', dark: '#9a8a63', glyph: 'cross',
    trait: 'Mend: heal an ally for 9 instead of attacking',
    blurb: 'Carries bandages, soup, and strong opinions.',
    special: {
      name: 'Sanctuary', cd: 4, target: 'self', heal: 6,
      text: 'Every living keeper recovers 6 HP, wherever they stand.',
    },
  },
];

// Enemy kinds. gold is what a kill pays into the war chest.
export const FOES = {
  husk: {
    name: 'Ash Husk', hp: 14, atk: 6, def: 1, move: 3, minR: 1, maxR: 1,
    color: '#5b5f6e', dark: '#343743', glyph: 'claw', gold: 12,
    trait: 'Shambles toward the nearest hero',
  },
  spitter: {
    name: 'Cinder Spitter', hp: 11, atk: 6, def: 0, move: 3, minR: 2, maxR: 2,
    color: '#8a6d4f', dark: '#57432e', glyph: 'spit', gold: 16,
    trait: 'Lobs cinders from two tiles away',
  },
  wraith: {
    name: 'Pale Wraith', hp: 12, atk: 7, def: 0, move: 5, minR: 1, maxR: 1,
    color: '#a8b6c4', dark: '#64727f', glyph: 'wisp', gold: 20,
    trait: 'Fast, and hunts whoever is already hurt',
  },
  brute: {
    name: 'Cinder Brute', hp: 28, atk: 9, def: 2, move: 2, minR: 1, maxR: 1,
    color: '#6e4438', dark: '#42271f', glyph: 'horn', gold: 34,
    trait: 'Slow wall of ash. Below half health it enrages: +2 attack, +1 move',
  },
};

// Difficulty picked on the title screen. foeHp/foeAtk scale the ash host.
export const DIFFICULTIES = [
  { id: 'story', name: 'Story', foeHp: 0.8, foeAtk: -1, note: 'a gentler ash' },
  { id: 'standard', name: 'Standard', foeHp: 1, foeAtk: 0, note: 'the intended stand' },
  { id: 'ashen', name: 'Ashen', foeHp: 1.2, foeAtk: 1, note: 'for banner-keepers' },
];

// Three stands. heroes/enemies are [kindOrId, col, row] starting tiles.
// wave: reinforcements that arrive at the start of that player turn —
// finishing before they land is allowed, and pays the par bonus sooner.
export const STAGES = [
  {
    name: 'The Ford at Dusk',
    brief: 'Ash husks are crossing the river road. Hold the ford.',
    objective: 'Rout the ash host',
    par: 5,
    map: [
      '..F...F..',
      '.F..H....',
      '....~~...',
      '..#..~~.F',
      '....~~...',
      '.H...F...',
      '..F....F.',
    ],
    heroes: [['bram', 1, 3], ['wren', 0, 2], ['sella', 0, 4], ['tobin', 1, 5]],
    enemies: [
      ['husk', 7, 2], ['husk', 7, 4], ['husk', 8, 3],
      ['spitter', 8, 1], ['husk', 6, 5],
    ],
    wave: null,
  },
  {
    name: 'Pinewood Ambush',
    brief: 'Wraiths in the trees. The pines cover whoever stands in them — use that.',
    objective: 'Rout the ambush — more ash is coming',
    par: 6,
    map: [
      '.FF...FF.',
      'F..#...F.',
      '..F...F..',
      '.H..F..H.',
      '..F...F..',
      '.F..#..F.',
      '.FF...FF.',
    ],
    heroes: [['bram', 1, 3], ['wren', 0, 1], ['sella', 0, 5], ['tobin', 1, 4]],
    enemies: [
      ['wraith', 7, 1], ['wraith', 7, 5], ['husk', 6, 3], ['husk', 8, 3],
      ['spitter', 8, 0], ['spitter', 8, 6], ['husk', 5, 2],
    ],
    wave: { turn: 4, foes: [['wraith', 8, 3], ['husk', 8, 2]] },
  },
  {
    name: 'The Ashen Court',
    brief: 'The brute that burned the banner hall is waiting. End it.',
    objective: 'Fell the Cinder Brute and its court',
    par: 6,
    map: [
      '..#...#..',
      '.H..F..H.',
      '....F....',
      '.F.....F.',
      '....F....',
      '.H..F..H.',
      '..#...#..',
    ],
    heroes: [['bram', 1, 3], ['wren', 0, 2], ['sella', 0, 4], ['tobin', 1, 5]],
    enemies: [
      ['brute', 7, 3], ['wraith', 6, 1], ['wraith', 6, 5],
      ['spitter', 8, 2], ['spitter', 8, 4], ['husk', 5, 3], ['husk', 7, 0],
    ],
    wave: { turn: 5, foes: [['husk', 8, 6], ['spitter', 8, 0]] },
  },
];

// War-chest shop, offered between stages. apply() mutates the party bonuses.
export const SHOP = [
  {
    id: 'dressing', name: 'Field Dressing', price: 30,
    text: 'Every hero recovers 12 HP right now.',
  },
  {
    id: 'sharpen', name: 'Sharpen & String', price: 45,
    text: '+1 attack for the whole party, for good.',
  },
  {
    id: 'banner', name: 'Reinforced Banner', price: 45,
    text: '+3 max HP for the whole party, healed on the spot.',
  },
  {
    id: 'boots', name: 'Marching Boots', price: 60,
    text: '+1 movement for the whole party, for good.',
  },
  {
    id: 'kindling', name: 'Dry Kindling', price: 40,
    text: 'Specials recharge 1 turn faster, for good.',
  },
];
