// Ember Banner — static game data: unit classes, terrain, and the three stages.
// Everything here is plain data; engine.js turns it into a live battle.

export const COLS = 9;
export const ROWS = 7;

// Terrain codes used in the stage maps below.
//   .  meadow   plain ground
//   F  forest   costs 2 to enter, a unit standing in it takes 2 less damage
//   H  hill     costs 2 to enter, +1 attack and +1 range for ranged units on it
//   ~  river    impassable
//   #  ruins    impassable, blocks nothing else (no line-of-sight rule)
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0 },
  F: { name: 'Pinewood', cost: 2, cover: 2 },
  H: { name: 'Hill', cost: 2, cover: 0, high: true },
  '~': { name: 'River', cost: Infinity, cover: 0 },
  '#': { name: 'Ruins', cost: Infinity, cover: 0 },
};

// Hero classes. minR/maxR are the attack range band in Manhattan distance.
export const HEROES = [
  {
    id: 'bram', name: 'Bram', cls: 'Knight', hp: 27, atk: 8, def: 3, move: 3,
    minR: 1, maxR: 1, color: '#d9a441', dark: '#8a5f1d', glyph: 'shield',
    trait: 'Bulwark: adjacent allies take 1 less damage',
    blurb: 'Holds the line so the others do not have to.',
  },
  {
    id: 'wren', name: 'Wren', cls: 'Archer', hp: 18, atk: 7, def: 1, move: 3,
    minR: 2, maxR: 3, color: '#7fae5a', dark: '#4a6b32', glyph: 'bow',
    trait: 'High ground: +1 range and +1 attack from a hill',
    blurb: 'Counts arrows the way misers count coins.',
  },
  {
    id: 'sella', name: 'Sella', cls: 'Ember Mage', hp: 16, atk: 9, def: 0, move: 3,
    minR: 1, maxR: 2, color: '#c8543c', dark: '#7e3122', glyph: 'flame',
    trait: 'Ember Nova: splash 3 damage to enemies beside her target',
    blurb: 'The banner burns because she asks it to.',
  },
  {
    id: 'tobin', name: 'Tobin', cls: 'Field Cleric', hp: 20, atk: 5, def: 1, move: 3,
    minR: 1, maxR: 1, heal: 9, color: '#e8ddc4', dark: '#9a8a63', glyph: 'cross',
    trait: 'Mend: heal an ally for 9 instead of attacking',
    blurb: 'Carries bandages, soup, and strong opinions.',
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
    name: 'Cinder Brute', hp: 30, atk: 9, def: 2, move: 2, minR: 1, maxR: 1,
    color: '#6e4438', dark: '#42271f', glyph: 'horn', gold: 34,
    trait: 'Slow wall of ash and bad temper',
  },
};

// Three stages. heroes/enemies are [kindOrId, col, row] starting tiles.
export const STAGES = [
  {
    name: 'The Ford at Dusk',
    brief: 'Ash husks are crossing the river road. Hold the ford.',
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
  },
  {
    name: 'Pinewood Ambush',
    brief: 'Wraiths in the trees. The pines cover whoever stands in them — use that.',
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
  },
  {
    name: 'The Ashen Court',
    brief: 'The brute that burned the banner hall is waiting. End it.',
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
];
