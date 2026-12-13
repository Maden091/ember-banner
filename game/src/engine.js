// Ember Banner — battle rules. Pure logic, no drawing: state in, decisions out.
// main.js owns input and animation; render.js only reads the state built here.
// v2 adds: specials + cooldowns, Shield Wall guard, danger zone, enemy intent,
// reinforcement waves, brute enrage and difficulty scaling.

import { COLS, ROWS, TERRAIN, HEROES, FOES, STAGES, DIFFICULTIES } from './data.js';

let nextId = 1;

export function makeUnit(kind, side, col, row, bonus, diff) {
  const base = side === 'hero' ? HEROES.find((h) => h.id === kind) : FOES[kind];
  const b = side === 'hero' ? bonus : { atk: 0, hp: 0, move: 0 };
  const d = side === 'foe' && diff ? diff : { foeHp: 1, foeAtk: 0 };
  const maxHp = Math.max(1, Math.round((base.hp + b.hp) * d.foeHp));
  return {
    uid: nextId++, kind, side, col, row,
    name: base.name, cls: base.cls || base.name,
    maxHp, hp: maxHp,
    atk: Math.max(1, base.atk + b.atk + d.foeAtk), def: base.def,
    move: base.move + b.move,
    minR: base.minR, maxR: base.maxR, heal: base.heal || 0,
    color: base.color, dark: base.dark, glyph: base.glyph,
    trait: base.trait, blurb: base.blurb || '', gold: base.gold || 0,
    special: base.special || null, cd: 0, guard: 0, enraged: false,
    moved: false, acted: false, alive: true,
    px: col, py: row, // fractional tile position, for slide animation
    flash: 0, lungeDx: 0, lungeDy: 0, deadT: 0,
  };
}

export function newBattle(stageIndex, bonus, carriedHp, difficultyId = 'standard') {
  const stage = STAGES[stageIndex];
  const diff = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[1];
  const units = [];
  for (const [kind, col, row] of stage.heroes) {
    const u = makeUnit(kind, 'hero', col, row, bonus, diff);
    if (carriedHp && carriedHp[kind] != null) {
      u.hp = Math.max(1, Math.min(u.maxHp, carriedHp[kind]));
    }
    units.push(u);
  }
  for (const [kind, col, row] of stage.enemies) {
    units.push(makeUnit(kind, 'foe', col, row, bonus, diff));
  }
  return {
    stageIndex, stage, map: stage.map, units, diff,
    turn: 1, phase: 'player', // player | enemy | won | lost
    selected: null, hover: null, log: [], waveSent: false,
  };
}

// Spawn a stage's reinforcement wave, nudging to a free neighbour if the
// landing tile is occupied. Returns the units that arrived.
export function spawnWave(state, bonus) {
  const wave = state.stage.wave;
  if (!wave || state.waveSent || state.turn < wave.turn) return [];
  state.waveSent = true;
  const arrived = [];
  for (const [kind, col, row] of wave.foes) {
    let spot = null;
    for (const [c, r] of [[col, row], [col - 1, row], [col, row - 1], [col, row + 1], [col - 1, row - 1], [col - 1, row + 1]]) {
      if (inBounds(c, r) && isFinite(TERRAIN[tileAt(state, c, r)].cost) && !unitAt(state, c, r)) {
        spot = { c, r }; break;
      }
    }
    if (!spot) continue;
    const u = makeUnit(kind, 'foe', spot.c, spot.r, bonus, state.diff);
    state.units.push(u);
    arrived.push(u);
  }
  return arrived;
}

export const inBounds = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
export const tileAt = (state, c, r) => state.map[r][c];
export const unitAt = (state, c, r) =>
  state.units.find((u) => u.alive && u.col === c && u.row === r) || null;
export const dist = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
export const heroesOf = (s) => s.units.filter((u) => u.side === 'hero' && u.alive);
export const foesOf = (s) => s.units.filter((u) => u.side === 'foe' && u.alive);

// Effective attack band: a ranged unit on a hill reaches one tile farther.
export function rangeBand(state, u) {
  const high = TERRAIN[tileAt(state, u.col, u.row)].high;
  const ranged = u.maxR > 1;
  return { min: u.minR, max: u.maxR + (high && ranged ? 1 : 0) };
}

export function canHit(state, attacker, target) {
  const band = rangeBand(state, attacker);
  const d = dist(attacker, target);
  return d >= band.min && d <= band.max;
}

// Dijkstra over terrain costs. Units block: allies can be passed through,
// enemies cannot; nobody may stop on an occupied tile.
// Returns a Map "c,r" -> {cost, prev} including the start tile.
export function reachable(state, u) {
  const key = (c, r) => c + ',' + r;
  const best = new Map([[key(u.col, u.row), { cost: 0, prev: null }]]);
  const queue = [{ c: u.col, r: u.row, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.c, cur.r)).cost) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = cur.c + dc, r = cur.r + dr;
      if (!inBounds(c, r)) continue;
      const step = TERRAIN[tileAt(state, c, r)].cost;
      if (!isFinite(step)) continue;
      const occ = unitAt(state, c, r);
      if (occ && occ.side !== u.side) continue; // cannot pass through enemies
      const cost = cur.cost + step;
      if (cost > u.move) continue;
      const k = key(c, r);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { cost, prev: key(cur.c, cur.r) });
        queue.push({ c, r, cost });
      }
    }
  }
  // Occupied tiles are walk-through only, never a destination.
  for (const k of [...best.keys()]) {
    const [c, r] = k.split(',').map(Number);
    const occ = unitAt(state, c, r);
    if (occ && occ !== u) best.delete(k);
  }
  return best;
}

export function pathTo(reach, col, row) {
  const path = [];
  let k = col + ',' + row;
  while (k) {
    const [c, r] = k.split(',').map(Number);
    path.unshift({ col: c, row: r });
    k = reach.get(k)?.prev;
  }
  return path;
}

// Every tile some foe could strike next enemy phase: from each tile a foe can
// reach, every tile inside its attack band. This is the danger overlay (D).
export function dangerTiles(state) {
  const danger = new Set();
  for (const foe of foesOf(state)) {
    const reach = reachable(state, foe);
    for (const k of reach.keys()) {
      const [c, r] = k.split(',').map(Number);
      const ghost = { ...foe, col: c, row: r };
      const band = rangeBand(state, ghost);
      for (let dc = -band.max; dc <= band.max; dc++) {
        for (let dr = -band.max; dr <= band.max; dr++) {
          const d = Math.abs(dc) + Math.abs(dr);
          if (d < band.min || d > band.max) continue;
          if (inBounds(c + dc, r + dr)) danger.add((c + dc) + ',' + (r + dr));
        }
      }
    }
  }
  return danger;
}

// Damage attacker would deal to target right now, with every modifier named
// so the forecast panel can explain itself. Deterministic: no dice.
// opts.bonus adds flat damage (Piercing Shot); opts.noCounter skips the reply.
export function forecast(state, attacker, target, opts = {}) {
  const notes = [];
  let dmg = attacker.atk + (opts.bonus || 0);
  if (opts.bonus) notes.push(`piercing +${opts.bonus}`);
  if (TERRAIN[tileAt(state, attacker.col, attacker.row)].high && attacker.maxR > 1) {
    dmg += 1; notes.push('high ground +1');
  }
  // Flanking: another ally of the attacker already stands beside the target.
  const flank = state.units.some((u) =>
    u.alive && u !== attacker && u.side === attacker.side && dist(u, target) === 1);
  if (flank) { dmg += 2; notes.push('flanked +2'); }
  dmg -= target.def;
  if (target.def) notes.push(`armour −${target.def}`);
  const cover = TERRAIN[tileAt(state, target.col, target.row)].cover;
  if (cover) { dmg -= cover; notes.push(`pinewood cover −${cover}`); }
  // Bram's Bulwark shields adjacent allies (not himself).
  const bulwark = target.side === 'hero' && target.kind !== 'bram' &&
    state.units.some((u) => u.alive && u.kind === 'bram' && dist(u, target) === 1);
  if (bulwark) { dmg -= 1; notes.push('Bulwark −1'); }
  if (target.guard > 0) { dmg -= 3; notes.push('Shield Wall −3'); }
  dmg = Math.max(1, dmg);
  const kills = dmg >= target.hp;
  let counter = null;
  if (!kills && !opts.noCounter && canHit(state, target, attacker)) {
    counter = forecastRaw(state, target, attacker);
  }
  return { dmg, kills, counter, notes, flank };
}

// Counter damage without recursing into another counter.
function forecastRaw(state, attacker, target) {
  let dmg = attacker.atk;
  if (TERRAIN[tileAt(state, attacker.col, attacker.row)].high && attacker.maxR > 1) dmg += 1;
  const flank = state.units.some((u) =>
    u.alive && u !== attacker && u.side === attacker.side && dist(u, target) === 1);
  if (flank) dmg += 2;
  dmg -= target.def;
  dmg -= TERRAIN[tileAt(state, target.col, target.row)].cover;
  const bulwark = target.side === 'hero' && target.kind !== 'bram' &&
    state.units.some((u) => u.alive && u.kind === 'bram' && dist(u, target) === 1);
  if (bulwark) dmg -= 1;
  if (target.guard > 0) dmg -= 3;
  return Math.max(1, dmg);
}

// --- Enemy AI -------------------------------------------------------------
// Each foe scores every tile it can reach (plus staying put) and, from there,
// every hero it could hit. It prefers: a kill, then the most damage, then
// hurting the cleric/mage, then simply closing distance. Wraiths weight
// wounded heroes higher. Deterministic, so a careful player can read it.
export function planFoe(state, foe) {
  const reach = reachable(state, foe);
  const heroes = heroesOf(state);
  let best = null;
  for (const k of reach.keys()) {
    const [c, r] = k.split(',').map(Number);
    const ghost = { ...foe, col: c, row: r };
    for (const hero of heroes) {
      if (!canHit(state, ghost, hero)) continue;
      // Score with the real forecast by temporarily standing there.
      const oc = foe.col, or_ = foe.row;
      foe.col = c; foe.row = r;
      const f = forecast(state, foe, hero);
      foe.col = oc; foe.row = or_;
      let score = f.dmg * 10;
      if (f.kills) score += 500;
      if (hero.kind === 'tobin') score += 18;
      if (hero.kind === 'sella') score += 12;
      if (foe.kind === 'wraith') score += (hero.maxHp - hero.hp) * 2;
      score -= (f.counter || 0) * 4;
      score -= reach.get(k).cost; // prefer not to wander
      if (!best || score > best.score) best = { score, col: c, row: r, target: hero, dmg: f.dmg, kills: f.kills };
    }
  }
  if (best) return { ...best, path: pathTo(reach, best.col, best.row) };
  // Nobody in reach: advance toward the nearest hero (wraiths: most wounded).
  const sorted = [...heroes].sort((a, b) =>
    foe.kind === 'wraith'
      ? (a.hp - b.hp) || dist(foe, a) - dist(foe, b)
      : dist(foe, a) - dist(foe, b));
  const prey = sorted[0];
  let dest = { col: foe.col, row: foe.row }, bestScore = Infinity;
  for (const k of reach.keys()) {
    const [c, r] = k.split(',').map(Number);
    const d = Math.abs(c - prey.col) + Math.abs(r - prey.row);
    const score = d * 10 + reach.get(k).cost;
    if (score < bestScore) { bestScore = score; dest = { col: c, row: r }; }
  }
  return { col: dest.col, row: dest.row, target: null, dmg: 0, kills: false, path: pathTo(reach, dest.col, dest.row) };
}

// Intent markers for the player phase: what each foe would do if the turn
// ended right now. uid -> {targetName, dmg, kills} or null (just advancing).
export function foeIntents(state) {
  const intents = new Map();
  if (heroesOf(state).length === 0) return intents;
  for (const foe of foesOf(state)) {
    const plan = planFoe(state, foe);
    intents.set(foe.uid, plan.target
      ? { target: plan.target, dmg: plan.dmg, kills: plan.kills }
      : null);
  }
  return intents;
}

// The brute enrages once, below half health. Returns true on the turn it does.
export function checkEnrage(u) {
  if (u.kind === 'brute' && u.alive && !u.enraged && u.hp <= u.maxHp / 2) {
    u.enraged = true;
    u.atk += 2;
    u.move += 1;
    return true;
  }
  return false;
}

export function checkEnd(state) {
  if (foesOf(state).length === 0) state.phase = 'won';
  else if (heroesOf(state).length === 0) state.phase = 'lost';
  return state.phase;
}

// End-of-game rank: fast, intact and rich is an S. Purely for the end card.
export function finalRank(stats, heroesAlive, difficultyId) {
  let score = heroesAlive * 30 + Math.max(0, 60 - stats.turns * 2)
    + Math.min(40, Math.floor(stats.goldEarned / 8));
  if (difficultyId === 'ashen') score += 25;
  if (difficultyId === 'story') score -= 15;
  return score >= 170 ? 'S' : score >= 135 ? 'A' : score >= 100 ? 'B' : 'C';
}
