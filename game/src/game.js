// Ember Banner v4 — a turn-based tactics game in three stands.
//
// Four banner-keepers hold a ford, a pinewood and an ash court against the
// ash host on a 9x7 grid. There are no dice anywhere: damage is arithmetic,
// forecast in full before you commit, and the tiles the host can strike next
// turn are hatched red from the first order. Every unit, pine and river is
// drawn in code on one canvas; sound is procedural WebAudio. No assets,
// no dependencies, no network.
//
// This file is the whole game: data, rules, enemy intent, rendering, input
// and the turn loop, in that order.

const W = 1280, H = 800;              // logical canvas, scaled to fit
const COLS = 9, ROWS = 7, TILE = 80;  // the board
const BX = 24, BY = 76;               // board origin
const PX = 768, PW = 488;             // right-hand panel

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

// ---------------------------------------------------------------- palette
// Warm parchment ink on near-black umber; one ember accent, one gold.
// The board carries the colour, the chrome stays quiet.
const C = {
  ink: '#f3ead8', dim: '#c9bda3', faint: '#8d8271',
  bg: '#1d1913', panel: '#2a241b', panel2: '#332b20', line: '#4a3f30',
  ember: '#e8763a', emberDeep: '#b34a1f', gold: '#e8b84b',
  good: '#8fce6a', bad: '#e4573d', move: '#5aa7e8', danger: '#e4573d',
  ash: '#2e3448', ashEdge: '#171c2a',
};
const FONT = 'Georgia, "Times New Roman", serif';

// ------------------------------------------------------------------- data
// Terrain codes: . plain  T pinewood (+1 cover, cost 2)  ^ hill (cost 2,
// ranged units +1 attack and +1 range)  ~ river (impassable)  = ford
// R ruin (impassable)  * ember crack (plain, stage 3 dressing)
const TERRAIN = {
  '.': { cost: 1 }, '=': { cost: 1 }, '*': { cost: 1 },
  'T': { cost: 2, cover: 1 }, '^': { cost: 2, hill: true },
  '~': { cost: 99 }, 'R': { cost: 99 },
};

const HEROES = [
  { id: 'bram', name: 'Bram', role: 'Knight', hp: 27, atk: 8, def: 3, move: 3,
    range: [1, 1], colour: '#e8b84b', dark: '#8a6420',
    special: 'Shield Wall', cd: 3,
    blurb: 'Bram and adjacent allies take 3 less damage until your next turn.',
    trait: 'Bulwark: neighbours take 1 less damage.' },
  { id: 'wren', name: 'Wren', role: 'Archer', hp: 18, atk: 7, def: 1, move: 3,
    range: [2, 3], colour: '#7fb85c', dark: '#3f6428',
    special: 'Piercing Shot', cd: 3,
    blurb: 'A shot at range 2–4 for +4 damage. It draws no counterattack.',
    trait: 'High ground: +1 range and +1 attack from a hill.' },
  { id: 'sella', name: 'Sella', role: 'Ember Mage', hp: 17, atk: 9, def: 0, move: 3,
    range: [1, 2], colour: '#d95436', dark: '#7c2a18',
    special: 'Kindled Nova', cd: 3,
    blurb: 'Blast a tile within 3; every foe on or beside it takes 6.',
    trait: 'Splash: her attacks scorch neighbours for 3.' },
  { id: 'tobin', name: 'Tobin', role: 'Field Cleric', hp: 22, atk: 5, def: 2, move: 3,
    range: [1, 1], colour: '#efe3c8', dark: '#9a8a68',
    special: 'Sanctuary', cd: 4,
    blurb: 'Every living keeper recovers 6 HP, wherever they stand.',
    trait: 'Mend: click a wounded ally to heal 9 instead of attacking.' },
];

const FOES = {
  husk:    { name: 'Ash Husk', hp: 14, atk: 6, def: 1, move: 3, range: [1, 1], gold: 8,
             note: 'Shambles straight at the nearest keeper.' },
  spitter: { name: 'Cinder Spitter', hp: 11, atk: 7, def: 0, move: 3, range: [2, 2], gold: 10,
             note: 'Lobs cinders from exactly two tiles away.' },
  wraith:  { name: 'Pale Wraith', hp: 12, atk: 8, def: 0, move: 4, range: [1, 1], gold: 12,
             note: 'Runs down whoever is already hurt.' },
  brute:   { name: 'Cinder Brute', hp: 34, atk: 10, def: 2, move: 2, range: [1, 1], gold: 30,
             note: 'Enrages below half health: +2 attack, +1 move.' },
};

const STAGES = [
  { name: 'The Ford at Dusk', par: 5, ground: ['#66784a', '#5d6f43'],
    map: [
      '..T...T..',
      '.T..^...T',
      '....~~...',
      '.R.====..',
      '..T.~~.T.',
      '....~~...',
      '.T..^..T.',
    ],
    heroes: [[2, 3], [1, 5], [1, 4], [2, 5]],
    foes: [['husk', 6, 2], ['husk', 7, 4], ['husk', 6, 5], ['spitter', 8, 1], ['husk', 8, 3]],
    waves: [] },
  { name: 'The Pinewood Ambush', par: 6, ground: ['#4d6647', '#445c3f'],
    map: [
      'T..T...T.',
      '.T...T...',
      '..T.R..T.',
      '.T..^..T.',
      '...T...T.',
      'T...R.T..',
      '.T..T...T',
    ],
    heroes: [[1, 3], [0, 2], [0, 4], [1, 5]],
    foes: [['wraith', 7, 1], ['husk', 6, 3], ['spitter', 8, 3], ['husk', 7, 5], ['wraith', 6, 6]],
    waves: [{ turn: 3, foes: [['husk', 8, 0], ['spitter', 8, 6]] }] },
  { name: 'The Ashen Court', par: 7, ground: ['#5c5648', '#524c40'],
    map: [
      '..R...R..',
      '.**...**.',
      '....^....',
      '.R..*..R.',
      '....*....',
      '.**...**.',
      '..R...R..',
    ],
    heroes: [[2, 3], [1, 2], [1, 4], [2, 5]],
    foes: [['brute', 6, 3], ['wraith', 7, 1], ['spitter', 8, 2], ['husk', 6, 5], ['wraith', 7, 5], ['spitter', 8, 4]],
    waves: [{ turn: 3, foes: [['husk', 8, 0], ['husk', 8, 6]] }] },
];

const SHOP = [
  { id: 'dressing', name: 'Field dressing', price: 18, text: 'Every keeper recovers 8 HP now.' },
  { id: 'whet', name: 'Sharpening', price: 26, text: '+1 attack for the whole party, for good.' },
  { id: 'banner', name: 'Reinforced banner', price: 24, text: '+3 max HP for the whole party.' },
  { id: 'boots', name: 'Marching boots', price: 22, text: '+1 movement for the whole party.' },
  { id: 'kindling', name: 'Dry kindling', price: 20, text: 'Specials recharge one turn faster.' },
];

const DIFFICULTY = {
  story:    { label: 'Story', foeHp: 0.85, foeAtk: -1 },
  standard: { label: 'Standard', foeHp: 1, foeAtk: 0 },
  ashen:    { label: 'Ashen', foeHp: 1.15, foeAtk: 1 },
};

// ------------------------------------------------------------------ state
const S = {
  screen: 'title',          // title | battle | shop | end
  howto: false,
  difficulty: 'standard',
  stage: 0, turn: 1, gold: 40,
  heroes: [], foes: [],
  selected: null, hover: null, hoverTile: null,
  moved: false, undo: null, aiming: null,   // aiming: 'pierce' | 'nova'
  dangerOn: true, phase: 'player',          // player | enemy | won | lost
  coach: 0,                 // 0 off, 1 move Bram, 2 wait, 3 end turn
  log: [], banner: null, shake: 0,
  bought: {}, upgrades: { atk: 0, hp: 0, move: 0, cd: 0 },
  stats: { kills: 0, turns: 0, fallen: 0 },
  muted: false, shot: null, time: 0,
};
let buttons = [];           // rebuilt every frame: {x,y,w,h,label,fn,opts}
let floaters = [], particles = [], projectiles = [], rings = [];
let anim = null;            // current tween; input locks while it runs
let animQueue = [];

// ---------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;
const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const tileAt = (x, y) => STAGES[S.stage].map[y][x];
const centre = (x, y) => [BX + x * TILE + TILE / 2, BY + y * TILE + TILE / 2];
// Deterministic speckle so the ground does not shimmer between frames.
const hash = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
};
const allUnits = () => [...S.heroes, ...S.foes].filter(u => u.hp > 0);
const unitAt = (x, y) => allUnits().find(u => u.x === x && u.y === y);
const livingHeroes = () => S.heroes.filter(u => u.hp > 0);
const livingFoes = () => S.foes.filter(u => u.hp > 0);

function say(text) {
  S.log.unshift(text);
  S.log = S.log.slice(0, 3);
  statusEl.textContent = text;
}
function floater(x, y, text, colour, big) {
  floaters.push({ x, y, text, colour, big: !!big, t: 0 });
}
function burst(x, y, colour, n, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 90);
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.5 + Math.random() * 0.5, t: 0, colour, r: 2 + Math.random() * 3 });
  }
}
function ring(x, y, colour) { rings.push({ x, y, colour, t: 0 }); }

// ------------------------------------------------------------------ audio
// Short procedural blips; the context only opens after a user gesture.
let audioCtx = null;
function tone(freq, dur, type, gain, slide) {
  if (S.muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, audioCtx.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  select: () => tone(520, 0.07, 'triangle', 0.04),
  step: () => tone(210, 0.05, 'sine', 0.03),
  hit: () => tone(160, 0.16, 'sawtooth', 0.07, 70),
  shoot: () => tone(880, 0.14, 'triangle', 0.05, 320),
  heal: () => { tone(523, 0.18, 'sine', 0.05); setTimeout(() => tone(784, 0.22, 'sine', 0.05), 90); },
  special: () => tone(392, 0.3, 'triangle', 0.07, 784),
  die: () => tone(300, 0.4, 'sawtooth', 0.06, 60),
  coin: () => tone(1175, 0.12, 'sine', 0.045),
  turn: () => tone(440, 0.12, 'triangle', 0.05),
  deny: () => tone(140, 0.12, 'square', 0.035),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.06), i * 130)),
};

// ------------------------------------------------------------------ rules
function makeHeroes() {
  return HEROES.map((h, i) => ({
    ...h, side: 'hero', idx: i, x: 0, y: 0,
    maxHp: h.hp + S.upgrades.hp, hp: h.hp + S.upgrades.hp,
    atk: h.atk + S.upgrades.atk, move: h.move + S.upgrades.move,
    cdLeft: 0, acted: false, px: 0, py: 0, flash: 0, lunge: 0, dead: 0,
  }));
}
function makeFoe(kind, x, y) {
  const base = FOES[kind], d = DIFFICULTY[S.difficulty];
  const hp = Math.round(base.hp * d.foeHp);
  return { ...base, kind, side: 'foe', x, y, maxHp: hp, hp,
    atk: Math.max(1, base.atk + d.foeAtk), acted: false,
    px: 0, py: 0, flash: 0, lunge: 0, dead: 0, enraged: false };
}

function startCampaign() {
  S.gold = 40; S.stage = 0; S.bought = {};
  S.upgrades = { atk: 0, hp: 0, move: 0, cd: 0 };
  S.stats = { kills: 0, turns: 0, fallen: 0 };
  S.heroes = makeHeroes();
  startStage(0, true);
}

function startStage(n, fresh) {
  S.stage = n; S.turn = 1; S.phase = 'player'; S.screen = 'battle';
  S.selected = null; S.moved = false; S.undo = null; S.aiming = null;
  floaters = []; particles = []; projectiles = []; rings = []; animQueue = []; anim = null;
  const st = STAGES[n];
  S.heroes.forEach((h, i) => {
    if (!fresh && h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2);   // the fallen return
    if (fresh) h.hp = h.maxHp;
    h.x = st.heroes[i][0]; h.y = st.heroes[i][1];
    h.acted = false; h.cdLeft = 0; h.dead = 0;
    [h.px, h.py] = centre(h.x, h.y);
  });
  S.foes = st.foes.map(([k, x, y]) => {
    const f = makeFoe(k, x, y);
    [f.px, f.py] = centre(x, y);
    return f;
  });
  S.coach = n === 0 ? 1 : 0;
  select(livingHeroes()[0]);
  S.banner = { text: 'Stage ' + (n + 1) + ' — ' + st.name, sub: 'Rout the ash host', t: 0 };
  say(n === 0
    ? 'Bram is selected. Click the gold-ringed tile to move him — red hatching is where the ash can strike.'
    : st.name + '. The banner advances.');
}

// Tiles a unit can reach this turn, with the path to each. Occupied tiles
// block passage; allies may be passed but not stopped on.
function reachable(u) {
  const out = new Map();
  const seen = new Map([[key(u.x, u.y), { cost: 0, path: [] }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0, path: [] }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const step = TERRAIN[tileAt(x, y)].cost;
      if (step > 50) continue;
      const occ = unitAt(x, y);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + step;
      if (cost > u.move) continue;
      const prev = seen.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const path = [...cur.path, [x, y]];
      seen.set(key(x, y), { cost, path });
      queue.push({ x, y, cost, path });
      if (!occ) out.set(key(x, y), path);
    }
  }
  out.delete(key(u.x, u.y));
  return out;
}

function rangeOf(u, fromTile) {
  let [lo, hi] = u.range;
  if (u.id === 'wren' && tileAt(fromTile ? fromTile[0] : u.x, fromTile ? fromTile[1] : u.y) === '^') hi += 1;
  return [lo, hi];
}
const inRange = (u, target, fromTile) => {
  const [lo, hi] = rangeOf(u, fromTile);
  const d = fromTile
    ? Math.abs(fromTile[0] - target.x) + Math.abs(fromTile[1] - target.y)
    : dist(u, target);
  return d >= lo && d <= hi;
};

// Exact damage, with every modifier named for the forecast panel.
function damage(attacker, defender, bonus) {
  const notes = [];
  let dmg = attacker.atk + (bonus || 0);
  if (bonus) notes.push('special +' + bonus);
  if (attacker.id === 'wren' && tileAt(attacker.x, attacker.y) === '^') {
    dmg += 1; notes.push('high ground +1');
  }
  const flanked = allUnits().some(u => u.side === attacker.side && u !== attacker
    && dist(u, defender) === 1);
  if (flanked) { dmg += 2; notes.push('flanking +2'); }
  let armour = defender.def;
  if (defender.side === 'hero') {
    const bram = S.heroes[0];
    if (bram.hp > 0 && defender !== bram && dist(bram, defender) === 1) {
      armour += 1; notes.push('Bulwark +1');
    }
    if (S.shieldWall && (defender === bram || dist(bram, defender) === 1)) {
      armour += 3; notes.push('Shield Wall +3');
    }
  }
  if (armour) { dmg -= armour; notes.push('armour −' + armour); }
  if (tileAt(defender.x, defender.y) === 'T') { dmg -= 1; notes.push('pinewood cover −1'); }
  return { dmg: Math.max(1, dmg), notes };
}

// Every tile the ash host could strike on its next turn: move, then reach.
function dangerTiles() {
  const set = new Set();
  for (const f of livingFoes()) {
    const spots = [[f.x, f.y], ...[...reachable(f).keys()].map(k => k.split(',').map(Number))];
    const [lo, hi] = f.range;
    for (const [sx, sy] of spots) {
      for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
        const d = Math.abs(x - sx) + Math.abs(y - sy);
        if (d >= lo && d <= hi) set.add(key(x, y));
      }
    }
  }
  return set;
}
// A foe wears "!" when some keeper would fall to it if the turn ended now.
function lethalFoes() {
  const set = new Set();
  for (const f of livingFoes()) {
    const spots = [[f.x, f.y], ...[...reachable(f).keys()].map(k => k.split(',').map(Number))];
    for (const h of livingHeroes()) {
      const canHit = spots.some(([sx, sy]) => {
        const d = Math.abs(h.x - sx) + Math.abs(h.y - sy);
        return d >= f.range[0] && d <= f.range[1];
      });
      if (canHit && damage(f, h).dmg >= h.hp) set.add(f);
    }
  }
  return set;
}

// --------------------------------------------------------------- animation
// One tween at a time from a queue; input locks while the queue drains.
function enqueue(dur, step, done) { animQueue.push({ dur, step, done, t: 0 }); }
function pumpAnim(dt) {
  if (!anim && animQueue.length) anim = animQueue.shift();
  if (!anim) return;
  anim.t += dt;
  const t = clamp(anim.t / anim.dur, 0, 1);
  anim.step(t);
  if (t >= 1) { const d = anim.done; anim = null; if (d) d(); }
}
const busy = () => !!anim || animQueue.length > 0;

function animateMove(u, path, done) {
  const points = [[u.px, u.py], ...path.map(([x, y]) => centre(x, y))];
  const seg = 0.13;
  enqueue(seg * path.length, t => {
    const f = t * path.length, i = Math.min(path.length - 1, Math.floor(f));
    const local = f - i;
    u.px = lerp(points[i][0], points[i + 1][0], local);
    u.py = lerp(points[i][1], points[i + 1][1], local) - Math.sin(local * Math.PI) * 5;
  }, () => { [u.px, u.py] = centre(u.x, u.y); if (done) done(); });
  sfx.step();
}

function strike(attacker, defender, bonus, opts) {
  opts = opts || {};
  const { dmg } = damage(attacker, defender, bonus);
  const ranged = dist(attacker, defender) > 1 || opts.projectile;
  const land = () => {
    defender.hp -= dmg;
    defender.flash = 1;
    S.shake = Math.max(S.shake, dmg >= 9 ? 5 : 3);
    const [cx, cy] = centre(defender.x, defender.y);
    floater(cx, cy - 44, '−' + dmg, defender.side === 'hero' ? '#ff9a7a' : '#ffd9a0', dmg >= 9);
    ring(cx, cy, C.ember);
    burst(cx, cy - 10, defender.side === 'hero' ? '#e8763a' : '#9aa3c0', 10, 110);
    sfx.hit();
    if (attacker.id === 'sella' && !opts.noSplash) {
      for (const other of livingFoes()) {
        if (other !== defender && dist(other, defender) === 1) {
          other.hp -= 3; other.flash = 1;
          const [ox, oy] = centre(other.x, other.y);
          floater(ox, oy - 44, '−3', '#ffb27a');
          burst(ox, oy - 10, '#e8763a', 6, 80);
        }
      }
    }
    checkDeaths();
  };
  if (ranged) {
    const [x1, y1] = centre(attacker.x, attacker.y);
    const [x2, y2] = centre(defender.x, defender.y);
    const p = { x1, y1: y1 - 18, x2, y2: y2 - 14, t: 0,
      colour: attacker.id === 'sella' ? '#ff9a4d' : '#f3ead8' };
    projectiles.push(p);
    sfx.shoot();
    enqueue(0.34, t => { p.t = t; }, () => {
      projectiles = projectiles.filter(q => q !== p);
      land();
      if (opts.after) opts.after();
    });
  } else {
    const [tx, ty] = centre(defender.x, defender.y);
    const [ax, ay] = centre(attacker.x, attacker.y);
    enqueue(0.3, t => {
      const k = Math.sin(t * Math.PI) * 0.38;
      attacker.px = lerp(ax, tx, k); attacker.py = lerp(ay, ty, k);
      if (t > 0.45 && !attacker.struck) { attacker.struck = true; land(); }
    }, () => {
      attacker.px = ax; attacker.py = ay; attacker.struck = false;
      if (opts.after) opts.after();
    });
  }
  return dmg;
}

function checkDeaths() {
  // Not allUnits(): that filters to the living, which is exactly who we
  // are not looking for here.
  for (const u of [...S.heroes, ...S.foes]) {
    if (u.hp <= 0 && !u.dead) {
      u.dead = 0.0001;
      const [cx, cy] = centre(u.x, u.y);
      burst(cx, cy - 12, u.side === 'hero' ? '#e8b84b' : '#e8763a', 22, 140);
      sfx.die();
      if (u.side === 'foe') {
        S.gold += u.gold; S.stats.kills++;
        floater(cx, cy - 66, '+' + u.gold + ' g', C.gold);
        sfx.coin();
        say(u.name + ' falls. +' + u.gold + ' gold for the war chest.');
      } else {
        S.stats.fallen++;
        say(u.name + ' is down. The banner still stands — ' + livingHeroes().length + ' keepers left.');
      }
    }
  }
  if (S.phase !== 'player' && S.phase !== 'enemy') return;
  if (!livingHeroes().length) return endBattle(false);
  if (!livingFoes().length && S.screen === 'battle') {
    const pending = STAGES[S.stage].waves.some(w => w.turn > S.turn);
    if (!pending) endBattle(true);
  }
}

function endBattle(won) {
  if (S.phase === 'won' || S.phase === 'lost') return;
  S.phase = won ? 'won' : 'lost';
  S.coach = 0;
  if (!won) {
    S.banner = { text: 'The banner falls', sub: 'Stage ' + (S.stage + 1) + ' — ' + STAGES[S.stage].name, t: 0 };
    enqueue(1.6, () => {}, () => { S.screen = 'end'; });
    return;
  }
  const par = STAGES[S.stage].par;
  const bonus = S.turn <= par ? 20 : 0;
  if (bonus) S.gold += bonus;
  for (const h of livingHeroes()) {
    const [cx, cy] = centre(h.x, h.y);
    burst(cx, cy - 30, '#e8b84b', 14, 90);
  }
  S.banner = { text: 'Stand held', t: 0,
    sub: 'Cleared in ' + S.turn + ' turns (par ' + par + ')' + (bonus ? ' — +' + bonus + ' gold' : '') };
  sfx.win();
  enqueue(1.7, () => {}, () => {
    if (S.stage >= STAGES.length - 1) S.screen = 'end';
    else S.screen = 'shop';
  });
}

// ---------------------------------------------------------------- actions
function select(u) {
  S.selected = u; S.moved = false; S.undo = null; S.aiming = null;
  if (u) sfx.select();
}
function readyHeroes() { return livingHeroes().filter(h => !h.acted); }
function advanceSelection() {
  const next = readyHeroes()[0];
  select(next || null);
  if (!next) say('Every keeper has acted. End the turn when you are ready.');
}
function finishAction(u) {
  u.acted = true;
  if (S.coach === 2) { S.coach = 3; say('Wren is up — but first, press End turn and watch the ash answer.'); }
  if (S.phase === 'player') advanceSelection();
}

function doMove(u, x, y) {
  const path = reachable(u).get(key(x, y));
  if (!path) return false;
  S.undo = { u, x: u.x, y: u.y };
  u.x = x; u.y = y; S.moved = true;
  animateMove(u, path);
  if (S.coach === 1) {
    S.coach = 2;
    say('Good ground. Now press Wait — Wren takes the next order.');
  } else {
    const targets = livingFoes().filter(f => inRange(u, f));
    say(targets.length
      ? u.name + ' can strike ' + targets.map(f => f.name).join(' or ') + ' — click a red ring, or Wait.'
      : u.name + ' holds here. Wait, or Undo to take the move back.');
  }
  return true;
}

function doAttack(u, target, bonus, opts) {
  S.undo = null;
  strike(u, target, bonus, { ...(opts || {}), after: () => {
    if (target.hp > 0 && !(opts && opts.noCounter) && inRange(target, u)) {
      say(target.name + ' answers back.');
      strike(target, u, 0, { after: () => finishAction(u) });
    } else finishAction(u);
  }});
  say(u.name + ' strikes ' + target.name + '.');
}

function doMend(u, ally) {
  S.undo = null;
  const healed = Math.min(9, ally.maxHp - ally.hp);
  ally.hp += healed;
  const [cx, cy] = centre(ally.x, ally.y);
  floater(cx, cy - 44, '+' + healed, C.good, true);
  burst(cx, cy - 16, '#8fce6a', 12, 70);
  sfx.heal();
  say('Tobin mends ' + ally.name + ' for ' + healed + ' HP.');
  enqueue(0.45, () => {}, () => finishAction(u));
}

function doWait(u) {
  S.undo = null;
  say(u.name + ' waits, banner high.');
  finishAction(u);
}

function doSpecial(u, targetTile) {
  if (u.cdLeft > 0) { sfx.deny(); return; }
  S.undo = null;
  u.cdLeft = Math.max(1, u.cd - S.upgrades.cd);
  sfx.special();
  if (u.id === 'bram') {
    S.shieldWall = true;
    for (const h of livingHeroes()) {
      if (h === u || dist(u, h) === 1) {
        const [cx, cy] = centre(h.x, h.y);
        ring(cx, cy, C.gold); floater(cx, cy - 44, 'shielded', C.gold);
      }
    }
    say('Shield Wall. Bram and his neighbours take 3 less damage until your next turn.');
    enqueue(0.5, () => {}, () => finishAction(u));
  } else if (u.id === 'tobin') {
    for (const h of livingHeroes()) {
      const healed = Math.min(6, h.maxHp - h.hp);
      h.hp += healed;
      const [cx, cy] = centre(h.x, h.y);
      if (healed) floater(cx, cy - 44, '+' + healed, C.good);
      burst(cx, cy - 16, '#8fce6a', 8, 60);
    }
    sfx.heal();
    say('Sanctuary. Every keeper recovers up to 6 HP.');
    enqueue(0.55, () => {}, () => finishAction(u));
  } else if (u.id === 'wren') {
    const target = unitAt(targetTile[0], targetTile[1]);
    say('Piercing Shot — no answer comes back.');
    strike(u, target, 4, { noCounter: true, after: () => finishAction(u) });
  } else if (u.id === 'sella') {
    const [cx, cy] = centre(targetTile[0], targetTile[1]);
    ring(cx, cy, '#ff9a4d'); ring(cx, cy, C.ember);
    burst(cx, cy - 8, '#ff9a4d', 30, 170);
    S.shake = Math.max(S.shake, 6);
    for (const f of livingFoes()) {
      if (Math.abs(f.x - targetTile[0]) + Math.abs(f.y - targetTile[1]) <= 1) {
        f.hp -= 6; f.flash = 1;
        const [fx, fy] = centre(f.x, f.y);
        floater(fx, fy - 44, '−6', '#ffb27a', true);
      }
    }
    say('Kindled Nova scorches the ash.');
    checkDeaths();
    enqueue(0.55, () => {}, () => finishAction(u));
  }
  S.aiming = null;
}

// -------------------------------------------------------------- enemy turn
function foePlan(f) {
  // Score every (destination, target) pair the foe could manage, then pick
  // the best. Wraiths hunt the wounded; everyone else takes the kill first.
  let best = null;
  const spots = [[f.x, f.y, []], ...[...reachable(f).entries()]
    .map(([k, path]) => [...k.split(',').map(Number), path])];
  for (const [sx, sy, path] of spots) {
    for (const h of livingHeroes()) {
      const d = Math.abs(h.x - sx) + Math.abs(h.y - sy);
      if (d < f.range[0] || d > f.range[1]) continue;
      const dmg = damage(f, h).dmg;
      let score = dmg * 10 + (dmg >= h.hp ? 500 : 0);
      if (f.kind === 'wraith') score += (h.maxHp - h.hp) * 6;
      if (f.kind === 'spitter') score += 15;              // prefers to keep distance
      score -= path.length;                               // tie-break: shorter walk
      if (!best || score > best.score) best = { score, sx, sy, path, target: h };
    }
  }
  if (best) return best;
  // Nobody in reach: advance on the nearest (or most wounded) keeper.
  const prey = livingHeroes().sort((a, b) =>
    (f.kind === 'wraith' ? a.hp - b.hp : dist(f, a) - dist(f, b)))[0];
  let bestSpot = { sx: f.x, sy: f.y, path: [], score: -Infinity };
  for (const [sx, sy, path] of spots) {
    const d = Math.abs(prey.x - sx) + Math.abs(prey.y - sy);
    const score = -d * 10 - path.length + (tileAt(sx, sy) === 'T' ? 3 : 0);
    if (score > bestSpot.score) bestSpot = { sx, sy, path, score };
  }
  return { ...bestSpot, target: null };
}

function endTurn() {
  if (S.phase !== 'player' || busy()) return;
  S.coach = 0; S.selected = null; S.aiming = null; S.undo = null;
  S.phase = 'enemy';
  S.banner = { text: 'The ash moves', sub: 'Turn ' + S.turn, t: 0 };
  sfx.turn();
  say('The ash host answers.');
  const queue = livingFoes();
  const stepFoe = () => {
    if (S.phase !== 'enemy') return;
    const f = queue.shift();
    if (!f) return beginPlayerTurn();
    if (f.hp <= 0) return stepFoe();
    if (f.kind === 'brute' && !f.enraged && f.hp <= f.maxHp / 2) {
      f.enraged = true; f.atk += 2; f.move += 1;
      const [cx, cy] = centre(f.x, f.y);
      floater(cx, cy - 52, 'ENRAGED', C.bad, true);
      burst(cx, cy - 14, '#e4573d', 18, 130);
      say('The Cinder Brute enrages — +2 attack, +1 move.');
    }
    const plan = foePlan(f);
    const act = () => {
      if (plan.target && plan.target.hp > 0) {
        strike(f, plan.target, 0, { after: () => {
          const h = plan.target;
          if (h.hp > 0 && inRange(h, f)) strike(h, f, 0, { after: stepFoe });
          else stepFoe();
        }});
      } else stepFoe();
    };
    if (plan.path.length) {
      f.x = plan.sx; f.y = plan.sy;
      animateMove(f, plan.path, act);
    } else act();
  };
  enqueue(0.7, () => {}, stepFoe);
}

function beginPlayerTurn() {
  S.turn++; S.stats.turns++;
  S.phase = 'player';
  S.shieldWall = false;
  for (const h of S.heroes) {
    h.acted = false;
    if (h.cdLeft > 0) h.cdLeft--;
  }
  const wave = STAGES[S.stage].waves.find(w => w.turn === S.turn);
  if (wave) {
    for (const [kind, x, y] of wave.foes) {
      if (unitAt(x, y)) continue;
      const f = makeFoe(kind, x, y);
      [f.px, f.py] = centre(x, y);
      S.foes.push(f);
      burst(f.px, f.py - 14, '#e8763a', 16, 120);
    }
    S.banner = { text: 'Reinforcements', sub: 'More ash pours in from the east', t: 0 };
    say('Reinforcements — the ash host is not spent yet.');
  } else {
    S.banner = { text: 'Turn ' + S.turn, sub: 'Your move', t: 0 };
    say('Turn ' + S.turn + '. ' + livingFoes().length + ' of the ash host remain.');
  }
  sfx.turn();
  select(readyHeroes()[0] || null);
}

// --------------------------------------------------------------- rendering
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size, colour, align, weight) {
  ctx.font = (weight || '') + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = colour;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, colour, lineH, align) {
  ctx.font = size + 'px ' + FONT;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(line, x, yy, size, colour, align);
      line = word; yy += lineH;
    } else line = trial;
  }
  if (line) text(line, x, yy, size, colour, align);
  return yy;
}

function drawTerrain(x, y) {
  const st = STAGES[S.stage];
  const px = BX + x * TILE, py = BY + y * TILE;
  ctx.fillStyle = st.ground[(x + y) % 2];
  ctx.fillRect(px, py, TILE, TILE);
  // Speckled ground: grass flecks on the green stages, ash grit on the court.
  for (let i = 0; i < 7; i++) {
    const gx = px + 8 + hash(x, y, i) * (TILE - 16);
    const gy = py + 8 + hash(y, x, i + 20) * (TILE - 16);
    ctx.fillStyle = S.stage === 2
      ? (i % 3 ? 'rgba(0,0,0,0.18)' : 'rgba(232,118,58,0.35)')
      : (i % 3 ? 'rgba(0,0,0,0.13)' : 'rgba(243,234,216,0.16)');
    ctx.fillRect(gx, gy, 3, 2);
  }
  const t = tileAt(x, y);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (t === '~' || t === '=') {
    ctx.fillStyle = t === '~' ? '#3d6079' : '#4a6d84';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(220,238,248,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 18 + i * 22 + Math.sin(S.time * 1.6 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 10, wy);
      ctx.quadraticCurveTo(px + 26, wy - 5, px + 42, wy);
      ctx.quadraticCurveTo(px + 58, wy + 5, px + 70, wy);
      ctx.stroke();
    }
    if (t === '=') {  // ford stones
      ctx.fillStyle = '#8b8578';
      for (const [ox, oy, r] of [[-18, -8, 11], [4, 6, 13], [22, -14, 9], [-4, -24, 8]]) {
        ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r, r * 0.62, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#a39b8a';
        ctx.beginPath(); ctx.ellipse(cx + ox - 2, cy + oy - 2, r * 0.6, r * 0.36, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#8b8578';
      }
    }
  } else if (t === 'T') {
    for (const [ox, oy, s] of [[-16, 8, 1], [14, 2, 1.25], [0, -14, 0.85]]) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy + 20 * s, 16 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(cx + ox - 2.5 * s, cy + oy + 8 * s, 5 * s, 12 * s);
      for (let i = 0; i < 3; i++) {
        const wdt = (26 - i * 6) * s, top = cy + oy - 26 * s + i * 13 * s;
        ctx.fillStyle = ['#2e4a2c', '#37563a', '#406644'][i];
        ctx.beginPath();
        ctx.moveTo(cx + ox - wdt / 2, top + 18 * s);
        ctx.lineTo(cx + ox, top);
        ctx.lineTo(cx + ox + wdt / 2, top + 18 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (t === '^') {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 16, 30, 9, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d7460';
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy + 18); ctx.lineTo(cx - 6, cy - 20);
    ctx.lineTo(cx + 8, cy - 6); ctx.lineTo(cx + 30, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#968c74';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy - 20); ctx.lineTo(cx + 8, cy - 6);
    ctx.lineTo(cx + 2, cy + 18); ctx.lineTo(cx - 14, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(243,234,216,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 12, cy - 8); ctx.lineTo(cx - 6, cy - 20); ctx.lineTo(cx + 1, cy - 10); ctx.stroke();
  } else if (t === 'R') {
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(px + 8, py + TILE - 16, TILE - 16, 8);
    for (const [ox, hgt] of [[-20, 44], [2, 58], [22, 34]]) {
      ctx.fillStyle = '#6f6a5e';
      ctx.fillRect(cx + ox - 7, cy + 22 - hgt, 14, hgt);
      ctx.fillStyle = '#86806f';
      ctx.fillRect(cx + ox - 7, cy + 22 - hgt, 5, hgt);
      ctx.fillStyle = '#57534a';
      ctx.fillRect(cx + ox - 9, cy + 22 - hgt - 5, 18, 6);
    }
    ctx.fillStyle = '#5b564c';
    ctx.fillRect(cx - 26, cy + 16, 52, 7);
  } else if (t === '*') {
    ctx.strokeStyle = 'rgba(232,118,58,' + (0.55 + Math.sin(S.time * 2.4 + x * 2 + y) * 0.25) + ')';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 14); ctx.lineTo(cx - 8, cy + 2);
    ctx.lineTo(cx + 6, cy + 10); ctx.lineTo(cx + 24, cy - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 2); ctx.lineTo(cx - 2, cy - 16);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,16,10,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// One silhouette per class, drawn big enough to read at arm's length.
function drawUnit(u) {
  const bob = u.hp > 0 && !u.acted && u.side === 'hero' && S.phase === 'player'
    ? Math.sin(S.time * 3 + u.idx * 1.7) * 1.6 : 0;
  const x = u.px, y = u.py + bob;
  const alpha = u.dead ? clamp(1 - u.dead * 1.6, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, u.py + 30, 24, 7, 0, 0, 7); ctx.fill();
  const flash = u.flash > 0.4;
  const body = (colour) => flash ? '#ffffff' : colour;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(18,14,9,0.85)';

  if (u.id === 'bram') {
    ctx.fillStyle = body('#c9932f');                       // plate
    ctx.beginPath(); ctx.moveTo(x - 17, y + 28); ctx.lineTo(x - 13, y - 8);
    ctx.lineTo(x + 13, y - 8); ctx.lineTo(x + 17, y + 28); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#e8b84b');                       // helm
    ctx.beginPath(); ctx.arc(x, y - 18, 12, Math.PI, 0); ctx.lineTo(x + 12, y - 6);
    ctx.lineTo(x - 12, y - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a2118'; ctx.fillRect(x - 8, y - 15, 16, 3.5);   // visor
    ctx.fillStyle = body('#d95436');                       // plume
    ctx.beginPath(); ctx.moveTo(x - 3, y - 29); ctx.quadraticCurveTo(x + 14, y - 34, x + 16, y - 20);
    ctx.quadraticCurveTo(x + 6, y - 24, x + 2, y - 27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body('#a8741f');                       // shield
    ctx.beginPath(); ctx.moveTo(x - 30, y - 12); ctx.lineTo(x - 12, y - 12);
    ctx.lineTo(x - 12, y + 8); ctx.quadraticCurveTo(x - 21, y + 22, x - 30, y + 8);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f3ead8';                             // ember drop on shield
    ctx.beginPath(); ctx.moveTo(x - 21, y - 6);
    ctx.quadraticCurveTo(x - 14, y + 4, x - 21, y + 9);
    ctx.quadraticCurveTo(x - 28, y + 4, x - 21, y - 6); ctx.fill();
    ctx.strokeStyle = '#d9d2c2'; ctx.lineWidth = 4;        // sword
    ctx.beginPath(); ctx.moveTo(x + 16, y + 8); ctx.lineTo(x + 30, y - 16); ctx.stroke();
    ctx.strokeStyle = '#6b4d1f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 12, y + 2); ctx.lineTo(x + 20, y + 12); ctx.stroke();
  } else if (u.id === 'wren') {
    ctx.fillStyle = body('#5c8f42');                       // cloak
    ctx.beginPath(); ctx.moveTo(x - 15, y + 28); ctx.lineTo(x - 9, y - 6);
    ctx.lineTo(x + 11, y - 6); ctx.lineTo(x + 16, y + 28); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#40662c');                       // hood
    ctx.beginPath(); ctx.moveTo(x - 13, y - 4);
    ctx.quadraticCurveTo(x - 12, y - 28, x + 3, y - 30);
    ctx.quadraticCurveTo(x + 15, y - 22, x + 12, y - 4);
    ctx.quadraticCurveTo(x, y - 11, x - 13, y - 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = flash ? '#fff' : '#e8c39a';
    ctx.beginPath(); ctx.arc(x, y - 14, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a2118';
    ctx.fillRect(x - 4.5, y - 16, 2.6, 2.6); ctx.fillRect(x + 2.5, y - 16, 2.6, 2.6);
    ctx.strokeStyle = '#6b4d1f'; ctx.lineWidth = 3.5;      // bow
    ctx.beginPath(); ctx.arc(x + 18, y + 2, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(243,234,216,0.85)'; ctx.lineWidth = 1.4;
    const bx1 = x + 18 + Math.cos(-1.25) * 19, by1 = y + 2 + Math.sin(-1.25) * 19;
    const bx2 = x + 18 + Math.cos(1.25) * 19, by2 = y + 2 + Math.sin(1.25) * 19;
    ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(x + 12, y + 2); ctx.lineTo(bx2, by2); ctx.stroke();
    ctx.strokeStyle = '#d9d2c2'; ctx.lineWidth = 2.2;      // nocked arrow
    ctx.beginPath(); ctx.moveTo(x + 10, y + 2); ctx.lineTo(x + 34, y + 2); ctx.stroke();
    ctx.fillStyle = '#d9d2c2';
    ctx.beginPath(); ctx.moveTo(x + 34, y - 2); ctx.lineTo(x + 40, y + 2); ctx.lineTo(x + 34, y + 6);
    ctx.closePath(); ctx.fill();
  } else if (u.id === 'sella') {
    ctx.fillStyle = body('#b23c22');                       // robe
    ctx.beginPath(); ctx.moveTo(x - 18, y + 28); ctx.lineTo(x - 6, y - 8);
    ctx.lineTo(x + 8, y - 8); ctx.lineTo(x + 18, y + 28); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#d95436');
    ctx.beginPath(); ctx.moveTo(x - 6, y - 8); ctx.lineTo(x + 8, y - 8);
    ctx.lineTo(x + 12, y + 28); ctx.lineTo(x - 2, y + 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = flash ? '#fff' : '#e8c39a';
    ctx.beginPath(); ctx.arc(x + 1, y - 15, 8, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#7c2a18');                       // tall hat
    ctx.beginPath(); ctx.moveTo(x - 14, y - 19); ctx.lineTo(x + 16, y - 19);
    ctx.lineTo(x + 4, y - 21); ctx.quadraticCurveTo(x + 2, y - 44, x + 16, y - 48);
    ctx.quadraticCurveTo(x - 2, y - 38, x - 6, y - 21); ctx.closePath();
    ctx.fill(); ctx.stroke();
    const glow = 0.7 + Math.sin(S.time * 5) * 0.3;         // ember orb
    ctx.fillStyle = 'rgba(255,154,77,' + glow * 0.35 + ')';
    ctx.beginPath(); ctx.arc(x + 22, y - 2, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb27a';
    ctx.beginPath(); ctx.arc(x + 22, y - 2, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3e0';
    ctx.beginPath(); ctx.arc(x + 20, y - 4, 2.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b4d1f'; ctx.lineWidth = 3;        // staff
    ctx.beginPath(); ctx.moveTo(x + 16, y + 26); ctx.lineTo(x + 22, y + 4); ctx.stroke();
  } else if (u.id === 'tobin') {
    ctx.fillStyle = body('#e2d4b4');                       // robe
    ctx.beginPath(); ctx.moveTo(x - 16, y + 28); ctx.lineTo(x - 10, y - 8);
    ctx.lineTo(x + 10, y - 8); ctx.lineTo(x + 16, y + 28); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#b8a67e');
    ctx.fillRect(x - 12, y + 10, 24, 5);                   // sash
    ctx.fillStyle = flash ? '#fff' : '#d9a878';
    ctx.beginPath(); ctx.arc(x, y - 17, 9.5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c4a33';                             // hair + beard
    ctx.beginPath(); ctx.arc(x, y - 20, 9.5, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 7, y - 11); ctx.lineTo(x + 7, y - 11);
    ctx.lineTo(x, y + 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b23c22';                             // cross
    ctx.fillRect(x - 2.2, y + 0, 4.4, 13); ctx.fillRect(x - 6, y + 3.5, 12, 4.4);
    ctx.strokeStyle = '#6b4d1f'; ctx.lineWidth = 3.5;      // staff with ring
    ctx.beginPath(); ctx.moveTo(x + 20, y + 28); ctx.lineTo(x + 20, y - 18); ctx.stroke();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 20, y - 25, 7, 0, 7); ctx.stroke();
  } else if (u.kind === 'husk') {
    ctx.fillStyle = body('#39415c');                       // hunched body
    ctx.beginPath(); ctx.moveTo(x - 18, y + 28);
    ctx.quadraticCurveTo(x - 22, y - 6, x - 8, y - 20);
    ctx.quadraticCurveTo(x + 8, y - 30, x + 16, y - 14);
    ctx.quadraticCurveTo(x + 20, y + 6, x + 17, y + 28);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(160,170,200,0.5)'; ctx.lineWidth = 2.4;   // ribs
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.arc(x, y - 2 + i * 9, 11 - i, 0.25, Math.PI - 0.25); ctx.stroke();
    }
    ctx.fillStyle = '#ffb27a';                             // ember eyes
    ctx.beginPath(); ctx.arc(x - 5, y - 17, 2.8, 0, 7); ctx.arc(x + 5, y - 17, 2.8, 0, 7); ctx.fill();
    ctx.strokeStyle = body('#39415c'); ctx.lineWidth = 6;  // dragging arms
    ctx.beginPath(); ctx.moveTo(x - 16, y + 2); ctx.lineTo(x - 24, y + 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 16, y + 2); ctx.lineTo(x + 24, y + 24); ctx.stroke();
  } else if (u.kind === 'spitter') {
    ctx.fillStyle = body('#4a3b52');
    ctx.beginPath(); ctx.ellipse(x, y + 8, 20, 21, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#5d4a66');
    ctx.beginPath(); ctx.ellipse(x, y + 14, 13, 13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = body('#3a2e42');                       // head
    ctx.beginPath(); ctx.arc(x, y - 16, 12, 0, 7); ctx.fill(); ctx.stroke();
    const mouth = 0.65 + Math.sin(S.time * 4 + u.x) * 0.35;
    ctx.fillStyle = 'rgba(255,140,60,' + mouth + ')';      // glowing maw
    ctx.beginPath(); ctx.ellipse(x, y - 11, 6.5, 4.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath(); ctx.arc(x - 5, y - 20, 2.4, 0, 7); ctx.arc(x + 5, y - 20, 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = body('#4a3b52');                       // stub horns
    ctx.beginPath(); ctx.moveTo(x - 11, y - 24); ctx.lineTo(x - 17, y - 34); ctx.lineTo(x - 5, y - 27);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 11, y - 24); ctx.lineTo(x + 17, y - 34); ctx.lineTo(x + 5, y - 27);
    ctx.closePath(); ctx.fill();
  } else if (u.kind === 'wraith') {
    ctx.fillStyle = body('rgba(196,206,228,0.92)');        // tattered cloak
    ctx.beginPath(); ctx.moveTo(x, y - 32);
    ctx.quadraticCurveTo(x + 18, y - 24, x + 15, y + 6);
    ctx.lineTo(x + 18, y + 28); ctx.lineTo(x + 8, y + 20); ctx.lineTo(x + 2, y + 29);
    ctx.lineTo(x - 5, y + 20); ctx.lineTo(x - 13, y + 28); ctx.lineTo(x - 15, y + 4);
    ctx.quadraticCurveTo(x - 18, y - 24, x, y - 32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = flash ? '#fff' : '#141a2a';            // hollow face
    ctx.beginPath(); ctx.ellipse(x, y - 18, 8.5, 10.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#bfe0ff';
    ctx.beginPath(); ctx.arc(x - 3.5, y - 20, 2, 0, 7); ctx.arc(x + 3.5, y - 20, 2, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(196,206,228,0.9)'; ctx.lineWidth = 4.5;   // claw arms
    ctx.beginPath(); ctx.moveTo(x - 13, y - 2); ctx.lineTo(x - 26, y + 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 13, y - 2); ctx.lineTo(x + 26, y + 12); ctx.stroke();
  } else if (u.kind === 'brute') {
    ctx.fillStyle = body('#33262e');                       // massive torso
    ctx.beginPath(); ctx.moveTo(x - 26, y + 30); ctx.lineTo(x - 24, y - 14);
    ctx.quadraticCurveTo(x, y - 26, x + 24, y - 14);
    ctx.lineTo(x + 26, y + 30); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = body('#45323e');                       // shoulder slabs
    ctx.beginPath(); ctx.ellipse(x - 24, y - 12, 13, 10, 0.4, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + 24, y - 12, 13, 10, -0.4, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = u.enraged ? '#ff6a3d' : 'rgba(232,118,58,0.75)';
    ctx.lineWidth = 2.6;                                   // ember cracks
    ctx.beginPath(); ctx.moveTo(x - 10, y - 8); ctx.lineTo(x - 2, y + 4); ctx.lineTo(x - 8, y + 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 12, y - 4); ctx.lineTo(x + 5, y + 8); ctx.lineTo(x + 13, y + 20); ctx.stroke();
    ctx.fillStyle = body('#241a20');                       // head
    ctx.beginPath(); ctx.arc(x, y - 24, 13, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = u.enraged ? '#ff5030' : '#ffb27a';
    ctx.beginPath(); ctx.arc(x - 5, y - 26, 3, 0, 7); ctx.arc(x + 5, y - 26, 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#d9d2c2';                             // fangs
    ctx.beginPath(); ctx.moveTo(x - 7, y - 16); ctx.lineTo(x - 4, y - 9); ctx.lineTo(x - 1, y - 16);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 1, y - 16); ctx.lineTo(x + 4, y - 9); ctx.lineTo(x + 7, y - 16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8b8578'; ctx.lineWidth = 5;        // horns
    ctx.beginPath(); ctx.moveTo(x - 11, y - 32); ctx.quadraticCurveTo(x - 26, y - 40, x - 28, y - 26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 11, y - 32); ctx.quadraticCurveTo(x + 26, y - 40, x + 28, y - 26); ctx.stroke();
  }
  ctx.restore();

  // Health bar with the number inside — readable without hovering.
  if (u.hp > 0) {
    const bw = 46, bx = x - bw / 2, byy = u.py + 33;
    ctx.fillStyle = 'rgba(12,10,7,0.82)';
    rr(bx - 1.5, byy - 1.5, bw + 3, 13, 4); ctx.fill();
    const frac = clamp(u.hp / u.maxHp, 0, 1);
    ctx.fillStyle = u.side === 'hero'
      ? (frac > 0.35 ? C.good : C.bad)
      : (frac > 0.35 ? '#c65a44' : '#e4573d');
    if (frac > 0) { rr(bx, byy, bw * frac, 10, 3); ctx.fill(); }
    text(String(u.hp), x, byy + 5.5, 10.5, '#fff8ea', 'center', 'bold');
    if (u.side === 'hero' && u.cdLeft <= 0 && !u.acted) {
      ctx.fillStyle = C.gold;
      ctx.beginPath(); ctx.arc(x + 24, y - 30, 8, 0, 7); ctx.fill();
      text('★', x + 24, y - 29.5, 11, '#3a2a08', 'center', 'bold');
    }
    if (u.acted && u.side === 'hero' && S.phase === 'player') {
      ctx.fillStyle = 'rgba(20,16,10,0.45)';
      ctx.beginPath(); ctx.ellipse(x, y + 2, 27, 34, 0, 0, 7); ctx.fill();
    }
  }
}

function drawBoard() {
  // Frame
  ctx.fillStyle = '#14100b';
  rr(BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 10); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  rr(BX - 8, BY - 8, COLS * TILE + 16, ROWS * TILE + 16, 10); ctx.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(x, y);

  const sel = S.selected;
  const inBattle = S.screen === 'battle' && S.phase === 'player' && !busy();

  // Danger zone: red wash plus diagonal hatching, so it reads at a glance
  // and in a still screenshot, not only in motion.
  if (S.dangerOn && (S.screen === 'battle' || S.screen === 'title')) {
    const danger = dangerTiles();
    ctx.save();
    ctx.beginPath(); ctx.rect(BX, BY, COLS * TILE, ROWS * TILE); ctx.clip();
    for (const k of danger) {
      const [x, y] = k.split(',').map(Number);
      const px = BX + x * TILE, py = BY + y * TILE;
      ctx.fillStyle = 'rgba(214,64,42,0.13)';
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(255,110,80,0.27)';
      ctx.lineWidth = 2;
      ctx.save();
      ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
      ctx.beginPath();
      for (let o = -TILE; o < TILE; o += 22) {
        ctx.moveTo(px + o, py + TILE);
        ctx.lineTo(px + o + TILE, py);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Reachable tiles for the selected keeper.
  let reach = null;
  if (inBattle && sel && sel.hp > 0 && !sel.acted && !S.moved && !S.aiming) {
    reach = reachable(sel);
    for (const k of reach.keys()) {
      const [x, y] = k.split(',').map(Number);
      const px = BX + x * TILE, py = BY + y * TILE;
      ctx.fillStyle = 'rgba(90,167,232,0.20)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(190,224,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.5, 0, 7); ctx.fill();
    }
    // Dotted path preview to the hovered tile.
    if (S.hoverTile && reach.has(key(S.hoverTile[0], S.hoverTile[1]))) {
      const path = reach.get(key(S.hoverTile[0], S.hoverTile[1]));
      ctx.fillStyle = '#fff8ea';
      let [px0, py0] = centre(sel.x, sel.y);
      for (const [x, y] of path) {
        const [cx, cy] = centre(x, y);
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(lerp(px0, cx, i / 4), lerp(py0, cy, i / 4), 3.2, 0, 7);
          ctx.fill();
        }
        px0 = cx; py0 = cy;
      }
    }
  }

  // Coach gold ring: the suggested first move, outside the danger zone.
  if (S.coach === 1 && S.screen === 'battle') {
    const [cx, cy] = centre(3, 4);   // reachable, and outside the red hatch
    const pulse = 1 + Math.sin(S.time * 4) * 0.08;
    ctx.strokeStyle = C.gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 30 * pulse, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,184,75,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 38 * pulse, 0, 7); ctx.stroke();
    text('1', cx, cy - 52, 17, C.gold, 'center', 'bold');
  }

  // Aiming overlay for Piercing Shot / Kindled Nova.
  if (inBattle && S.aiming && sel) {
    const reachTiles = S.aiming === 'nova' ? 3 : 4;
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - sel.x) + Math.abs(y - sel.y);
      const ok = S.aiming === 'nova' ? d <= 3 : d >= 2 && d <= reachTiles;
      if (!ok) continue;
      const px = BX + x * TILE, py = BY + y * TILE;
      ctx.fillStyle = 'rgba(232,184,75,0.30)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(232,184,75,0.9)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
    if (S.aiming === 'nova' && S.hoverTile) {
      ctx.strokeStyle = '#ff9a4d'; ctx.lineWidth = 3;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = S.hoverTile[0] + dx, y = S.hoverTile[1] + dy;
        if (inBoard(x, y)) ctx.strokeRect(BX + x * TILE + 4, BY + y * TILE + 4, TILE - 8, TILE - 8);
      }
    }
  }

  // Units, back row first so overlaps layer sensibly.
  const units = [...S.foes, ...S.heroes].sort((a, b) => a.py - b.py);
  for (const u of units) if (u.hp > 0 || u.dead) drawUnit(u);

  // Rings: selected keeper, strikeable foes, mendable allies, lethal intent.
  const lethal = S.screen === 'battle' ? lethalFoes() : new Set();
  if (sel && sel.hp > 0 && S.screen === 'battle') {
    const [cx, cy] = centre(sel.x, sel.y);
    ctx.strokeStyle = C.gold; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 30, 30, 10, 0, 0, 7); ctx.stroke();
    const bobY = Math.sin(S.time * 4) * 3;
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 52 + bobY); ctx.lineTo(cx + 8, cy - 52 + bobY);
    ctx.lineTo(cx, cy - 40 + bobY); ctx.closePath(); ctx.fill();
  }
  if (inBattle && sel && !sel.acted) {
    for (const f of livingFoes()) {
      const targetable = S.aiming === 'pierce'
        ? dist(sel, f) >= 2 && dist(sel, f) <= 4
        : !S.aiming && inRange(sel, f);
      if (!targetable) continue;
      const [cx, cy] = centre(f.x, f.y);
      const pulse = 1 + Math.sin(S.time * 5) * 0.05;
      ctx.strokeStyle = C.bad; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(cx, cy + 30, 30 * pulse, 10 * pulse, 0, 0, 7); ctx.stroke();
      // Damage preview chip above the foe.
      const bonus = S.aiming === 'pierce' ? 4 : 0;
      const dmg = damage(sel, f, bonus).dmg;
      const label = '−' + dmg + (dmg >= f.hp ? '  LETHAL' : '');
      ctx.font = 'bold 15px ' + FONT;
      const wdt = ctx.measureText(label).width + 18;
      ctx.fillStyle = dmg >= f.hp ? '#8f2d1a' : 'rgba(12,10,7,0.88)';
      rr(cx - wdt / 2, cy - 66, wdt, 24, 8); ctx.fill();
      text(label, cx, cy - 53.5, 15, dmg >= f.hp ? '#ffe2d2' : '#ffd9a0', 'center', 'bold');
    }
    if (sel.id === 'tobin' && !S.aiming) {
      for (const h of livingHeroes()) {
        if (h === sel || h.hp >= h.maxHp || dist(sel, h) > 1) continue;
        const [cx, cy] = centre(h.x, h.y);
        ctx.strokeStyle = C.good; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.ellipse(cx, cy + 30, 30, 10, 0, 0, 7); ctx.stroke();
        text('+9', cx, cy - 54, 15, C.good, 'center', 'bold');
      }
    }
  }
  for (const f of lethal) {
    const [cx, cy] = centre(f.x, f.y);
    ctx.fillStyle = '#8f2d1a';
    ctx.beginPath(); ctx.arc(cx + 28, cy - 38, 11, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffb27a'; ctx.lineWidth = 2; ctx.stroke();
    text('!', cx + 28, cy - 37.5, 16, '#ffe2d2', 'center', 'bold');
  }
  if (S.hoverTile && S.screen === 'battle') {
    const [hx, hy] = S.hoverTile;
    ctx.strokeStyle = 'rgba(243,234,216,0.75)'; ctx.lineWidth = 2;
    ctx.strokeRect(BX + hx * TILE + 2, BY + hy * TILE + 2, TILE - 4, TILE - 4);
  }
}

function drawEffects(dt) {
  for (const p of projectiles) {
    const x = lerp(p.x1, p.x2, p.t);
    const y = lerp(p.y1, p.y2, p.t) - Math.sin(p.t * Math.PI) * 46;
    ctx.strokeStyle = p.colour; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - (p.x2 - p.x1) * 0.06, y - (p.y2 - p.y1) * 0.06 + 4);
    ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
    if (Math.random() < 0.7) {
      particles.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: 20,
        life: 0.35, t: 0, colour: p.colour, r: 2 });
    }
  }
  particles = particles.filter(p => (p.t += dt) < p.life);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt;
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  rings = rings.filter(r => (r.t += dt) < 0.45);
  for (const r of rings) {
    ctx.globalAlpha = clamp(1 - r.t / 0.45, 0, 1);
    ctx.strokeStyle = r.colour; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 26, 12 + r.t * 90, 5 + r.t * 30, 0, 0, 7); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  floaters = floaters.filter(f => (f.t += dt) < 1.15);
  for (const f of floaters) {
    const pop = f.t < 0.16 ? 0.6 + (f.t / 0.16) * 0.55 : 1.15 - Math.min(0.15, (f.t - 0.16) * 0.4);
    const size = (f.big ? 30 : 22) * pop;
    ctx.globalAlpha = clamp(1.3 - f.t, 0, 1);
    ctx.font = 'bold ' + size + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(12,10,7,0.9)';
    const fy = f.y - f.t * 42;
    ctx.strokeText(f.text, f.x, fy);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, fy);
  }
  ctx.globalAlpha = 1;
}

// --------------------------------------------------------------------- UI
function button(x, y, w, h, label, fn, opts) {
  opts = opts || {};
  const hovered = S.mouse && S.mouse.x >= x && S.mouse.x <= x + w
    && S.mouse.y >= y && S.mouse.y <= y + h;
  const pulse = opts.pulse ? 0.5 + Math.sin(S.time * 5) * 0.5 : 0;
  ctx.fillStyle = opts.disabled ? '#241e16'
    : opts.primary ? (hovered ? '#f0824a' : C.ember)
    : opts.gold ? (hovered ? '#4a3a18' : '#3d3013')
    : hovered ? '#3d3426' : C.panel2;
  rr(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = opts.pulse ? 'rgba(232,184,75,' + (0.45 + pulse * 0.55) + ')'
    : opts.gold ? C.gold : opts.primary ? '#ffb27a' : C.line;
  ctx.lineWidth = opts.pulse ? 3.5 : 2;
  rr(x, y, w, h, 10); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 19,
    opts.disabled ? C.faint : opts.primary ? '#fff6ea' : opts.gold ? C.gold : C.ink,
    'center', 'bold');
  if (!opts.disabled) buttons.push({ x, y, w, h, fn });
}

function bannerMark(x, y, s) {
  ctx.fillStyle = C.gold;
  ctx.fillRect(x, y, 4 * s, 44 * s);
  ctx.fillStyle = '#c94a30';
  ctx.beginPath();
  ctx.moveTo(x + 4 * s, y + 2 * s);
  ctx.quadraticCurveTo(x + 26 * s, y - 3 * s, x + 44 * s, y + 5 * s);
  ctx.lineTo(x + 36 * s, y + 13 * s);
  ctx.lineTo(x + 44 * s, y + 21 * s);
  ctx.quadraticCurveTo(x + 24 * s, y + 26 * s, x + 4 * s, y + 24 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f3ead8';
  ctx.beginPath();
  ctx.moveTo(x + 18 * s, y + 5 * s);
  ctx.quadraticCurveTo(x + 24 * s, y + 13 * s, x + 18 * s, y + 18 * s);
  ctx.quadraticCurveTo(x + 12 * s, y + 13 * s, x + 18 * s, y + 5 * s);
  ctx.fill();
}

function drawTopBar() {
  ctx.fillStyle = '#211b13';
  ctx.fillRect(0, 0, W, 60);
  ctx.fillStyle = C.ember;
  ctx.fillRect(0, 60, W, 3);
  bannerMark(24, 10, 0.95);
  text('EMBER BANNER', 84, 31, 27, C.ink, 'left', 'bold');
  const sub = S.screen === 'battle' || S.screen === 'shop'
    ? 'Stage ' + (S.stage + 1) + ' of 3 — ' + STAGES[S.stage].name
    : 'three stands against the ash';
  text(sub, 318, 32, 19, C.dim);
  if (S.screen === 'battle') {
    const label = S.phase === 'player' ? 'Turn ' + S.turn + ' · your move'
      : S.phase === 'enemy' ? 'Turn ' + S.turn + ' · the ash moves' : 'Turn ' + S.turn;
    ctx.fillStyle = '#171310';
    rr(688, 12, 196, 38, 19); ctx.fill();
    text(label, 786, 32, 17.5, C.ink, 'center', 'bold');
    ctx.fillStyle = '#171310';
    rr(896, 12, 84, 38, 19); ctx.fill();
    text(S.gold + ' g', 938, 32, 18, C.gold, 'center', 'bold');
    const left = readyHeroes().length;
    button(992, 10, 168, 42,
      'End turn' + (S.phase === 'player' && left ? ' · ' + left + ' left' : ''),
      endTurn, { primary: true, size: 18, pulse: S.coach === 3,
        disabled: S.phase !== 'player' || busy() });
  }
  button(1172, 10, 84, 42, S.muted ? 'Muted' : 'Sound', () => { S.muted = !S.muted; },
    { size: 16 });
}

function unitCard(u, x, y, w) {
  ctx.fillStyle = C.panel2;
  rr(x, y, w, 104, 12); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
  rr(x, y, w, 104, 12); ctx.stroke();
  ctx.fillStyle = u.side === 'hero' ? u.colour : '#39415c';
  rr(x + 14, y + 14, 52, 52, 10); ctx.fill();
  text(u.side === 'hero' ? u.name[0] : '✦', x + 40, y + 41, 27,
    u.side === 'hero' ? '#2a2118' : '#ffb27a', 'center', 'bold');
  text(u.side === 'hero' ? 'Selected' : 'Ash host', x + 80, y + 24, 14.5, C.faint);
  text(u.name + (u.role ? ' · ' + u.role : ''), x + 80, y + 48, 24, C.ink, 'left', 'bold');
  const range = u.range[0] === u.range[1] ? u.range[0] : u.range[0] + '–' + u.range[1];
  text('HP ' + Math.max(0, u.hp) + '/' + u.maxHp + '   ATK ' + u.atk
    + '   DEF ' + u.def + '   Move ' + u.move + '   Range ' + range,
    x + 16, y + 82, 16.5, C.dim, 'left', 'bold');
  if (u.trait || u.note) {
    // trait line sits under the card, drawn by caller when space allows
  }
  return y + 104;
}

function drawPanel() {
  const x = PX, w = PW;
  ctx.fillStyle = C.panel;
  rr(x, BY - 8, w, 712, 14); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  rr(x, BY - 8, w, 712, 14); ctx.stroke();
  let y = BY + 8;
  // Objective strip
  ctx.fillStyle = '#1d1811';
  rr(x + 16, y, w - 32, 36, 9); ctx.fill();
  text('Objective: rout the ash host', x + 30, y + 19, 17, C.ink, 'left', 'bold');
  text('par ' + STAGES[S.stage].par, x + w - 30, y + 19, 16, C.gold, 'right', 'bold');
  y += 48;

  const sel = S.selected;
  const hoverUnit = S.hoverTile ? unitAt(S.hoverTile[0], S.hoverTile[1]) : null;
  const focus = (hoverUnit && hoverUnit.side === 'foe') ? hoverUnit : sel;
  if (focus) {
    y = unitCard(focus, x + 16, y, w - 32) + 6;
    const note = focus.trait || focus.note;
    if (note) { text(note, x + 18, y + 8, 15, C.faint); y += 24; }
  }

  // Forecast: exact numbers before commitment, counterattack included.
  const target = hoverUnit && hoverUnit.side === 'foe' && sel && !sel.acted
    && (S.aiming === 'pierce' ? dist(sel, hoverUnit) >= 2 && dist(sel, hoverUnit) <= 4
      : !S.aiming && inRange(sel, hoverUnit)) ? hoverUnit : null;
  if (target) {
    const bonus = S.aiming === 'pierce' ? 4 : 0;
    const hit = damage(sel, target, bonus);
    const after = Math.max(0, target.hp - hit.dmg);
    const counter = after > 0 && !bonus && inRange(target, sel)
      ? damage(target, sel).dmg : 0;
    ctx.fillStyle = '#3a2417';
    rr(x + 16, y, w - 32, 104, 12); ctx.fill();
    ctx.strokeStyle = C.ember; ctx.lineWidth = 2;
    rr(x + 16, y, w - 32, 104, 12); ctx.stroke();
    text('Forecast — no dice', x + 32, y + 20, 15, '#ffb27a', 'left', 'bold');
    text(sel.name + ' hits ' + target.name + ' for ' + hit.dmg
      + (after === 0 ? '  ·  LETHAL' : ''),
      x + 32, y + 46, 21, C.ink, 'left', 'bold');
    ctx.fillStyle = '#1d1811';
    rr(x + 32, y + 62, 250, 12, 6); ctx.fill();
    ctx.fillStyle = C.bad;
    if (after > 0) { rr(x + 32, y + 62, 250 * after / target.maxHp, 12, 6); ctx.fill(); }
    text(target.hp + ' → ' + after + ' HP', x + 296, y + 68, 16, '#ffb27a', 'left', 'bold');
    text(counter
      ? 'Counterattack: ' + counter + ' back (' + sel.name + ' ' + sel.hp + ' → '
        + Math.max(0, sel.hp - counter) + ')'
      : 'No counterattack from that range',
      x + 32, y + 90, 15.5, C.dim);
    if (hit.notes.length) {
      text(hit.notes.join(' · '), x + w - 32, y + 20, 14, C.gold, 'right');
    }
    y += 116;
  } else if (sel && sel.hp > 0) {
    // Special box doubles as the button hint.
    const ready = sel.cdLeft <= 0;
    ctx.fillStyle = ready ? '#3d3013' : '#241e16';
    rr(x + 16, y, w - 32, 72, 12); ctx.fill();
    ctx.strokeStyle = ready ? C.gold : C.line; ctx.lineWidth = 2;
    rr(x + 16, y, w - 32, 72, 12); ctx.stroke();
    text((ready ? '★ ' : '') + sel.special
      + (ready ? ' — ready (S)' : ' — back in ' + sel.cdLeft + ' turn' + (sel.cdLeft > 1 ? 's' : '')),
      x + 32, y + 22, 18, ready ? C.gold : C.faint, 'left', 'bold');
    wrap(sel.blurb, x + 32, y + 48, w - 64, 15.5, C.dim, 19);
    y += 84;
  }

  // Party roster with health bars.
  text('Your banner', x + 18, y + 8, 16, C.dim, 'left', 'bold');
  text(S.dangerOn ? 'red hatch = ash can strike there' : 'danger zone off (D)',
    x + w - 18, y + 8, 14.5, S.dangerOn ? '#ff9a7a' : C.faint, 'right');
  y += 22;
  for (const h of S.heroes) {
    ctx.fillStyle = h.hp > 0 ? h.colour : '#4a4238';
    rr(x + 16, y, 30, 30, 8); ctx.fill();
    text(h.name[0], x + 31, y + 16, 16, '#2a2118', 'center', 'bold');
    text(h.name + (h.cdLeft <= 0 && h.hp > 0 ? ' ★' : '')
      + (h.acted && h.hp > 0 ? ' · done' : h.hp <= 0 ? ' · down' : ''),
      x + 56, y + 16, 17, h.hp > 0 ? C.ink : C.faint, 'left', 'bold');
    ctx.fillStyle = '#1d1811';
    rr(x + 216, y + 6, 168, 16, 8); ctx.fill();
    const frac = clamp(h.hp / h.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.35 ? C.good : C.bad;
    if (frac > 0) { rr(x + 216, y + 6, 168 * frac, 16, 8); ctx.fill(); }
    text(Math.max(0, h.hp) + '/' + h.maxHp, x + w - 18, y + 16, 16, C.dim, 'right', 'bold');
    y += 35;
  }
  y += 2;
  const foes = livingFoes();
  text('Ash host · ' + foes.length + ' left', x + 18, y + 8, 16, C.dim, 'left', 'bold');
  y += 22;
  foes.slice(0, 6).forEach((f, i) => {
    const fx = x + 16 + (i % 2) * 232, fy = y + Math.floor(i / 2) * 27;
    text(f.name.replace('Ash ', '').replace('Cinder ', '').replace('Pale ', ''),
      fx, fy + 10, 15.5, C.dim);
    text(f.hp + '/' + f.maxHp, fx + 196, fy + 10, 15.5, '#ff9a7a', 'right', 'bold');
  });
  y += Math.ceil(Math.min(6, foes.length) / 2) * 27 + 6;

  ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x + 16, y); ctx.lineTo(x + w - 16, y); ctx.stroke();
  text('Battle log', x + 18, y + 15, 15, C.faint, 'left', 'bold');
  // Only as many log lines as fit above the panel's bottom edge.
  const room = BY - 8 + 712 - (y + 34);
  const lines = room > 74 ? 2 : 1;
  S.log.slice(0, lines).forEach((line, i) => {
    wrap(line, x + 18, y + 38 + i * 36, w - 36, 15, i ? C.faint : C.dim, 19);
  });
}

function drawBattleChrome() {
  drawBoard();
  drawPanel();
  // Hint bar + action row under the board.
  const hintY = BY + ROWS * TILE + 16;
  ctx.fillStyle = '#171310';
  rr(BX - 8, hintY, COLS * TILE + 16, 38, 10); ctx.fill();
  const sel = S.selected;
  let hint = 'Tab cycles keepers · D danger zone · S special · Enter ends turn';
  if (S.phase === 'enemy') hint = 'The ash host is moving…';
  else if (S.coach === 1) hint = 'Step 1 of 3 — click the gold-ringed tile: safe ground, outside the red hatch.';
  else if (S.coach === 2) hint = 'Step 2 of 3 — press Wait below. Wren takes the next order.';
  else if (S.coach === 3) hint = 'Step 3 of 3 — press End turn (top right) and watch the ash answer.';
  else if (S.aiming === 'pierce') hint = 'Piercing Shot: click a foe at range 2–4. Esc cancels.';
  else if (S.aiming === 'nova') hint = 'Kindled Nova: click a tile within 3. Everything on or beside it takes 6.';
  else if (sel && !S.moved) hint = sel.name + ' selected — blue tiles are reachable, red hatch is danger. Click to move.';
  else if (sel) hint = 'Click a red-ringed foe to strike' + (sel.id === 'tobin' ? ', a green-ringed ally to mend' : '') + ', or Wait.';
  text(hint, BX + COLS * TILE / 2, hintY + 20, 16.5,
    S.coach ? C.gold : C.ink, 'center', S.coach ? 'bold' : '');
  const by = hintY + 50, bh = 54;
  const canAct = S.phase === 'player' && sel && !sel.acted && !busy();
  button(BX - 8, by, 118, bh, 'Wait', () => doWait(sel),
    { disabled: !canAct, pulse: S.coach === 2, size: 19 });
  const specialLabel = sel
    ? (sel.cdLeft <= 0 ? '★ ' + sel.special : sel.special + ' · ' + sel.cdLeft)
    : 'Special';
  button(BX + 122, by, 216, bh, specialLabel, () => trySpecial(),
    { disabled: !canAct || sel.cdLeft > 0, gold: !!(sel && sel.cdLeft <= 0), size: 18 });
  button(BX + 350, by, 148, bh, 'Danger: ' + (S.dangerOn ? 'on' : 'off'),
    () => { S.dangerOn = !S.dangerOn; }, { size: 18 });
  button(BX + 510, by, 104, bh, 'Undo', () => {
    if (!S.undo) return;
    const { u, x, y } = S.undo;
    u.x = x; u.y = y; [u.px, u.py] = centre(x, y);
    S.moved = false; S.undo = null;
    say(u.name + ' steps back. Choose again.');
  }, { disabled: !S.undo || busy(), size: 18 });
  button(BX + 626, by, 110, bh, 'Restart', () => startStage(S.stage, false), { size: 18 });
}

function trySpecial() {
  const sel = S.selected;
  if (!sel || sel.acted || sel.cdLeft > 0 || busy()) { sfx.deny(); return; }
  if (sel.id === 'wren') {
    S.aiming = S.aiming === 'pierce' ? null : 'pierce';
    say(S.aiming ? 'Piercing Shot: click a foe at range 2–4.' : 'Piercing Shot lowered.');
  } else if (sel.id === 'sella') {
    S.aiming = S.aiming === 'nova' ? null : 'nova';
    say(S.aiming ? 'Kindled Nova: click a tile within 3.' : 'The ember cools.');
  } else {
    doSpecial(sel);
  }
}

function drawTitle() {
  drawBoard();   // the ford at dusk, danger already hatched, behind the panel
  ctx.fillStyle = 'rgba(18,14,9,0.55)';
  ctx.fillRect(0, 63, W, H - 63);
  // Left panel
  ctx.fillStyle = 'rgba(34,28,20,0.97)';
  rr(44, 92, 628, 648, 18); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  rr(44, 92, 628, 648, 18); ctx.stroke();
  bannerMark(84, 128, 1.7);
  text('EMBER', 84, 252, 76, C.ink, 'left', 'bold');
  text('BANNER', 84, 326, 76, C.ink, 'left', 'bold');
  text('No dice. Every wound is a decision.', 86, 380, 25, C.gold, 'left', 'bold');
  wrap('Four keepers, three stands, exact damage forecast before you commit. '
    + 'The red hatch shows where the ash can strike — plan around it, flank for +2, '
    + 'and spend the war chest between stands.',
    86, 420, 540, 18.5, C.dim, 26);
  // Three-click strip
  ctx.fillStyle = '#1d1811';
  rr(84, 486, 548, 86, 12); ctx.fill();
  ctx.strokeStyle = C.line; rr(84, 486, 548, 86, 12); ctx.stroke();
  text('Your first turn, in three clicks', 104, 510, 16.5, C.gold, 'left', 'bold');
  const steps = [['Move Bram', 'to the gold ring'], ['Press Wait', 'Wren is next'], ['End turn', 'the ash moves']];
  steps.forEach(([a, b], i) => {
    const sx = 104 + i * 182;
    ctx.fillStyle = C.ember;
    ctx.beginPath(); ctx.arc(sx + 13, 544, 13, 0, 7); ctx.fill();
    text(String(i + 1), sx + 13, 545, 15, '#fff6ea', 'center', 'bold');
    text(a, sx + 34, 538, 17, C.ink, 'left', 'bold');
    text(b, sx + 34, 558, 14.5, C.faint);
  });
  text('Difficulty', 86, 598, 15.5, C.faint, 'left', 'bold');
  ['story', 'standard', 'ashen'].forEach((d, i) => {
    button(84 + i * 186, 614, 176, 44, DIFFICULTY[d].label,
      () => { S.difficulty = d; },
      { gold: S.difficulty === d, size: 17 });
  });
  button(84, 674, 356, 56, 'Raise the banner', () => startCampaign(),
    { primary: true, size: 21 });
  button(456, 674, 176, 56, 'How to play', () => { S.howto = true; }, { size: 18 });
  // Keeper cards, right
  HEROES.forEach((h, i) => {
    const y = 92 + i * 166;
    ctx.fillStyle = 'rgba(42,36,27,0.97)';
    rr(700, y, 536, 154, 14); ctx.fill();
    ctx.strokeStyle = C.line; ctx.lineWidth = 1.5;
    rr(700, y, 536, 154, 14); ctx.stroke();
    ctx.fillStyle = h.colour;
    rr(720, y + 20, 56, 56, 11); ctx.fill();
    text(h.name[0], 748, y + 49, 29, '#2a2118', 'center', 'bold');
    text(h.name + ' · ' + h.role, 792, y + 38, 25, C.ink, 'left', 'bold');
    const range = h.range[0] === h.range[1] ? h.range[0] : h.range[0] + '–' + h.range[1];
    text('HP ' + h.hp + ' · ATK ' + h.atk + ' · Move ' + h.move + ' · Range ' + range,
      792, y + 66, 16.5, C.gold, 'left', 'bold');
    wrap('★ ' + h.special + ' — ' + h.blurb, 720, y + 102, 496, 16, C.dim, 21);
  });
}

function drawHowto() {
  ctx.fillStyle = 'rgba(12,10,7,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.panel;
  rr(240, 84, 800, 632, 18); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  rr(240, 84, 800, 632, 18); ctx.stroke();
  text('How to play', 288, 132, 34, C.ink, 'left', 'bold');
  const lines = [
    ['Your turn', 'Click a keeper (Tab cycles). Blue tiles are reachable; the dotted line previews the path. Then click a red-ringed foe to strike, a green-ringed ally to mend, or Wait. Undo takes back a move before you act.'],
    ['Exact damage', 'Attack − armour − pinewood cover, +2 when an ally already stands beside your target, +1 and +1 range for Wren on a hill. The forecast names every modifier and the counterattack. There are no dice.'],
    ['Read the ash', 'Red hatching is every tile the host can strike next turn (D toggles). A red ! means that foe can fell someone if you end the turn now. Wraiths hunt the wounded; the Brute enrages below half health.'],
    ['Specials', 'Each keeper has one, on a cooldown — S key or the gold button. A ★ means ready.'],
    ['The campaign', 'Three stands, one war chest. Kills pay gold, beating par pays a bonus, and the shop between stands upgrades the whole party. Fallen keepers return at half health; lose all four in one battle and the banner falls.'],
    ['Keys', 'Tab next keeper · S special · W wait · D danger zone · Enter end turn · Esc cancel · M mute.'],
  ];
  let y = 178;
  for (const [head, body] of lines) {
    text(head, 288, y, 19, C.gold, 'left', 'bold');
    y = wrap(body, 288, y + 27, 704, 17, C.dim, 23) + 40;
  }
  button(490, 648, 300, 52, 'Back', () => { S.howto = false; }, { primary: true, size: 19 });
}

function drawShop() {
  drawBoard();
  ctx.fillStyle = 'rgba(18,14,9,0.72)';
  ctx.fillRect(0, 63, W, H - 63);
  ctx.fillStyle = C.panel;
  rr(240, 92, 800, 624, 18); ctx.fill();
  ctx.strokeStyle = C.line; ctx.lineWidth = 2;
  rr(240, 92, 800, 624, 18); ctx.stroke();
  text('The war chest', 288, 140, 36, C.ink, 'left', 'bold');
  text('Stand ' + (S.stage + 1) + ' held · next: ' + STAGES[S.stage + 1].name,
    288, 176, 18, C.dim);
  ctx.fillStyle = '#171310';
  rr(876, 118, 116, 42, 21); ctx.fill();
  text(S.gold + ' g', 934, 140, 20, C.gold, 'center', 'bold');
  let y = 206;
  for (const item of SHOP) {
    const owned = S.bought[item.id];
    const afford = S.gold >= item.price;
    ctx.fillStyle = C.panel2;
    rr(288, y, 704, 74, 12); ctx.fill();
    ctx.strokeStyle = C.line; rr(288, y, 704, 74, 12); ctx.stroke();
    text(item.name, 312, y + 26, 20, C.ink, 'left', 'bold');
    text(item.text, 312, y + 52, 16, C.dim);
    button(846, y + 14, 122, 46, owned ? 'Bought' : item.price + ' g', () => {
      S.gold -= item.price;
      S.bought[item.id] = true;
      if (item.id === 'dressing') S.heroes.forEach(h => { if (h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + 8); });
      if (item.id === 'whet') { S.upgrades.atk++; S.heroes.forEach(h => h.atk++); }
      if (item.id === 'banner') { S.upgrades.hp += 3; S.heroes.forEach(h => { h.maxHp += 3; h.hp += 3; }); }
      if (item.id === 'boots') { S.upgrades.move++; S.heroes.forEach(h => h.move++); }
      if (item.id === 'kindling') S.upgrades.cd++;
      sfx.coin();
      say(item.name + ' bought for ' + item.price + ' gold.');
    }, { disabled: owned || !afford, gold: afford && !owned, size: 18 });
    y += 88;
  }
  button(420, y + 6, 440, 56, 'March to ' + STAGES[S.stage + 1].name,
    () => startStage(S.stage + 1, false), { primary: true, size: 19 });
}

function drawEnd() {
  drawBoard();
  ctx.fillStyle = 'rgba(18,14,9,0.74)';
  ctx.fillRect(0, 63, W, H - 63);
  const won = S.phase === 'won';
  ctx.fillStyle = C.panel;
  rr(340, 150, 600, 500, 18); ctx.fill();
  ctx.strokeStyle = won ? C.gold : C.line; ctx.lineWidth = 2.5;
  rr(340, 150, 600, 500, 18); ctx.stroke();
  bannerMark(596, 196, 1.9);
  text(won ? 'The banner stands' : 'The banner falls', 640, 316, 42, C.ink, 'center', 'bold');
  text(won ? 'Three stands held against the ash.' : 'The ash takes ' + STAGES[S.stage].name + '.',
    640, 356, 19, C.dim, 'center');
  const score = S.stats.kills * 100 + S.gold * 2 - S.stats.turns * 15 - S.stats.fallen * 120;
  const grade = !won ? '—' : score >= 1500 ? 'S' : score >= 1150 ? 'A' : score >= 800 ? 'B' : 'C';
  if (won) {
    ctx.fillStyle = '#3d3013';
    ctx.beginPath(); ctx.arc(640, 428, 42, 0, 7); ctx.fill();
    ctx.strokeStyle = C.gold; ctx.lineWidth = 2.5; ctx.stroke();
    text(grade, 640, 430, 48, C.gold, 'center', 'bold');
  }
  text('Foes felled ' + S.stats.kills + '   ·   Turns ' + S.stats.turns
    + '   ·   Keepers downed ' + S.stats.fallen + '   ·   Gold left ' + S.gold,
    640, won ? 506 : 440, 18, C.dim, 'center');
  button(460, 548, 360, 56, 'Raise it again', () => startCampaign(),
    { primary: true, size: 20 });
}

function drawBanner() {
  if (!S.banner) return;
  const t = S.banner.t;
  const a = t < 0.25 ? t / 0.25 : t > 1.5 ? clamp(1 - (t - 1.5) / 0.4, 0, 1) : 1;
  if (a <= 0) { S.banner = null; return; }
  ctx.save();
  ctx.globalAlpha = a;
  const wdt = 560, x = BX + COLS * TILE / 2 - wdt / 2, y = BY + 196;
  ctx.fillStyle = 'rgba(20,16,10,0.88)';
  rr(x, y, wdt, 104, 14); ctx.fill();
  ctx.strokeStyle = C.ember; ctx.lineWidth = 2.5;
  rr(x, y, wdt, 104, 14); ctx.stroke();
  text(S.banner.text, BX + COLS * TILE / 2, y + 40, 36, C.ink, 'center', 'bold');
  if (S.banner.sub) text(S.banner.sub, BX + COLS * TILE / 2, y + 76, 18, C.gold, 'center');
  ctx.restore();
}

// ------------------------------------------------------------------- input
function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W; canvas.height = H;
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
canvas.addEventListener('mousemove', e => {
  S.mouse = toGame(e);
  const tx = Math.floor((S.mouse.x - BX) / TILE);
  const ty = Math.floor((S.mouse.y - BY) / TILE);
  S.hoverTile = inBoard(tx, ty) ? [tx, ty] : null;
});
canvas.addEventListener('mouseleave', () => { S.mouse = null; S.hoverTile = null; });

canvas.addEventListener('click', e => {
  const p = toGame(e);
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      b.fn();
      return;
    }
  }
  if (S.screen !== 'battle' || S.phase !== 'player' || busy() || S.howto) return;
  const tx = Math.floor((p.x - BX) / TILE), ty = Math.floor((p.y - BY) / TILE);
  if (!inBoard(tx, ty)) return;
  boardClick(tx, ty);
});

function boardClick(tx, ty) {
  const sel = S.selected;
  const clicked = unitAt(tx, ty);
  if (S.aiming && sel) {
    if (S.aiming === 'pierce' && clicked && clicked.side === 'foe'
      && dist(sel, clicked) >= 2 && dist(sel, clicked) <= 4) {
      doSpecial(sel, [tx, ty]);
    } else if (S.aiming === 'nova' && Math.abs(tx - sel.x) + Math.abs(ty - sel.y) <= 3) {
      doSpecial(sel, [tx, ty]);
    } else sfx.deny();
    return;
  }
  if (sel && !sel.acted) {
    if (clicked && clicked.side === 'foe' && inRange(sel, clicked)) {
      doAttack(sel, clicked);
      return;
    }
    if (sel.id === 'tobin' && clicked && clicked.side === 'hero'
      && clicked !== sel && clicked.hp < clicked.maxHp && dist(sel, clicked) === 1) {
      doMend(sel, clicked);
      return;
    }
    if (!S.moved && !clicked && reachable(sel).has(key(tx, ty))) {
      doMove(sel, tx, ty);
      return;
    }
  }
  if (clicked && clicked.side === 'hero' && !clicked.acted) {
    select(clicked);
    say(clicked.name + ' selected — ' + clicked.special
      + (clicked.cdLeft <= 0 ? ' is ready (★).' : ' returns in ' + clicked.cdLeft + '.'));
  } else if (clicked && clicked.side === 'foe') {
    say(clicked.name + ': HP ' + clicked.hp + '/' + clicked.maxHp + ', ATK ' + clicked.atk
      + '. ' + clicked.note);
  }
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { S.muted = !S.muted; return; }
  if (S.howto) { if (k === 'escape' || k === 'enter') S.howto = false; return; }
  if (S.screen === 'title' && (k === 'enter' || k === ' ')) { startCampaign(); return; }
  if (S.screen !== 'battle') return;
  if (k === 'd') S.dangerOn = !S.dangerOn;
  else if (k === 'escape') { S.aiming = null; }
  else if (k === 'tab') {
    e.preventDefault();
    const ready = readyHeroes();
    if (!ready.length) return;
    const i = ready.indexOf(S.selected);
    select(ready[(i + 1) % ready.length]);
  }
  else if (k === 's') trySpecial();
  else if (k === 'w' && S.selected && !S.selected.acted && !busy()) doWait(S.selected);
  else if ((k === 'enter' || k === ' ') && S.phase === 'player') endTurn();
});

// -------------------------------------------------------------------- loop
let lastTs = 0;
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  S.time += dt;
  pumpAnim(dt);
  if (S.banner) S.banner.t += dt;
  for (const u of [...S.heroes, ...S.foes]) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);
    if (u.dead) u.dead += dt;
  }
  S.shake = Math.max(0, S.shake - dt * 22);
  buttons = [];
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (S.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake);
  }
  if (S.screen === 'title') drawTitle();
  else if (S.screen === 'battle') drawBattleChrome();
  else if (S.screen === 'shop') drawShop();
  else if (S.screen === 'end') drawEnd();
  drawEffects(dt);
  if (S.screen === 'battle') drawBanner();
  ctx.restore();
  drawTopBar();
  if (S.howto) drawHowto();
  requestAnimationFrame(frame);
}

// ------------------------------------------------- screenshot staging & QA
// ?shot=play|attack|title|shop stages a real mid-game moment for the cover
// screenshots (see shots.json). ?smoke=1 plays the coached first turn by
// itself and reports into the status line, for headless verification.
function backdrop() {
  S.heroes = makeHeroes();
  const st = STAGES[0];
  S.heroes.forEach((h, i) => {
    h.x = st.heroes[i][0]; h.y = st.heroes[i][1];
    [h.px, h.py] = centre(h.x, h.y);
  });
  S.foes = st.foes.map(([k, x, y]) => {
    const f = makeFoe(k, x, y);
    [f.px, f.py] = centre(x, y);
    return f;
  });
  S.selected = null; S.coach = 0;
}

function stageShot(name) {
  S.shot = name;
  if (name === 'title') { backdrop(); S.screen = 'title'; return; }
  startCampaign();
  S.banner = null;
  if (name === 'play') {
    // Turn 2 at the ford: Bram holds the crossing, Wren on the hill has a
    // husk ringed, danger hatched, forecast open.
    S.turn = 2; S.coach = 0; S.gold = 52;
    const [bram, wren, sella, tobin] = S.heroes;
    const place = (u, x, y) => { u.x = x; u.y = y; [u.px, u.py] = centre(x, y); };
    place(bram, 4, 3); place(wren, 4, 1); place(sella, 2, 4); place(tobin, 3, 5);
    sella.hp = 13; tobin.hp = 20;
    const husk = S.foes[0]; place(husk, 6, 2); husk.hp = 8;
    place(S.foes[1], 7, 4); place(S.foes[2], 6, 5);
    place(S.foes[3], 8, 1); S.foes[3].hp = 11;
    place(S.foes[4], 8, 3);
    select(wren);
    S.hoverTile = [6, 2];
    S.mouse = { x: BX + 6 * TILE + 40, y: BY + 2 * TILE + 40 };
    say('Wren takes the hill. The husk is in range — danger zone on.');
  } else if (name === 'attack') {
    startStage(2, false);
    S.banner = null; S.turn = 4; S.gold = 64;
    const [bram, wren, sella, tobin] = S.heroes;
    const place = (u, x, y) => { u.x = x; u.y = y; [u.px, u.py] = centre(x, y); };
    place(bram, 5, 3); place(wren, 3, 2); place(sella, 4, 4); place(tobin, 3, 5);
    bram.hp = 19; sella.hp = 12;
    const brute = S.foes[0];
    place(brute, 6, 3); brute.hp = 15; brute.enraged = true; brute.atk += 2; brute.move += 1;
    place(S.foes[1], 7, 1); place(S.foes[2], 8, 2); place(S.foes[3], 6, 5);
    place(S.foes[4], 7, 5); place(S.foes[5], 8, 4);
    select(bram);
    S.hoverTile = [6, 3];
    say('The Brute enrages at half health. Bram holds the court — the forecast shows the counter.');
    const [fx, fy] = centre(6, 3);
    floater(fx, fy - 84, 'ENRAGED', C.bad, true);
    floaters[0].t = 0.25;
    burst(fx, fy - 14, '#e8763a', 16, 130);
  } else if (name === 'shop') {
    S.gold = 74;
    S.heroes[0].hp = 18; S.heroes[2].hp = 11;
    S.screen = 'shop';
    say('Stand held. Spend the war chest before the pinewood.');
  }
}

function smoke() {
  const wait = (cond, then, tries) => {
    if (cond()) return then();
    if ((tries || 0) > 200) { statusEl.textContent = 'SMOKE_FAIL timeout'; return; }
    setTimeout(() => wait(cond, then, (tries || 0) + 1), 50);
  };
  startCampaign();
  const bram = S.heroes[0];
  wait(() => S.screen === 'battle' && S.coach === 1 && S.selected === bram, () => {
    boardClick(3, 4);                                   // gold ring
    wait(() => !busy() && S.coach === 2 && bram.x === 3 && bram.y === 4, () => {
      doWait(bram);
      wait(() => S.coach === 3 && S.selected === S.heroes[1], () => {
        endTurn();
        wait(() => S.phase === 'player' && S.turn === 2, () => {
          const wren = S.selected;
          const path = [...reachable(wren).keys()][0];
          const [mx, my] = path.split(',').map(Number);
          boardClick(mx, my);                            // a real move on turn 2
          wait(() => !busy() && S.moved, () => {
            statusEl.textContent = 'SMOKE_OK turn=' + S.turn
              + ' bram=' + bram.hp + ' foes=' + livingFoes().length
              + ' danger=' + dangerTiles().size;
            document.title = 'SMOKE_OK';
          });
        });
      });
    });
  });
}

const params = new URLSearchParams(location.search);
if (params.get('shot')) stageShot(params.get('shot'));
else backdrop();
if (params.get('smoke')) smoke();
window.__ember = { S, boardClick, doWait, endTurn, startCampaign, dangerTiles };
requestAnimationFrame(frame);
