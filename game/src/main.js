// Ember Banner — input, animation, and the turn loop.
// Rules live in engine.js, drawing in render.js; this file conducts.
// v2: active Specials, danger overlay, path preview, enemy intent, waves,
// brute enrage, difficulty, par bonus, end rank and next-hero auto-select.
// v3: a three-step opening coach (gold-ringed first move, hand-over, end
// turn), danger zone on from the first order, and harder-landing hits.

import { STAGES, SHOP, TERRAIN } from './data.js';
import {
  newBattle, reachable, pathTo, forecast, canHit, planFoe, checkEnd,
  unitAt, heroesOf, foesOf, dist, dangerTiles, foeIntents, spawnWave,
  checkEnrage, finalRank, tileAt,
} from './engine.js';
import { draw, buttonsFor, BOARD, W, H, tileCenter } from './render.js';
import { sfx, setMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const ui = {
  screen: 'title', // title | battle | shop | end
  showHow: false, busy: false, muted: false, wonGame: false,
  gold: 40, mouse: null, hoverTile: null, reach: null, path: null,
  undoSnapshot: null, banner: null, shake: 0,
  difficulty: 'standard', rank: null,
  danger: false, dangerSet: null, intents: null,
  coach: 0, coachTile: null, // 0 off | 1 move Bram | 2 hand over | 3 end turn
  targeting: null, targetTiles: null, // 'nova' | 'pierce'
  fx: { particles: [], floaters: [], projectiles: [], rings: [] },
  stats: { turns: 0, kills: 0, goldEarned: 0 },
};
let bonus = { atk: 0, hp: 0, move: 0, cd: 0 };
let state = newBattle(0, bonus, null, ui.difficulty);
let stageStart = null; // {hp: {kind: hp}, gold} for Restart stage

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}

function banner(text, sub, foe = false) {
  ui.banner = { text, sub, foe, t: 0, life: 1.5 };
}

// Danger set + foe intent are recomputed whenever the board changes, not
// every frame: both walk every foe's reachable tiles.
function refreshTactics() {
  ui.intents = foeIntents(state);
  ui.dangerSet = ui.danger ? dangerTiles(state) : null;
}

// --- tiny tween engine ----------------------------------------------------
const tweens = [];
function tween(dur, onUpdate) {
  return new Promise((resolve) => {
    tweens.push({ t: 0, dur, onUpdate, resolve });
  });
}
const wait = (dur) => tween(dur, () => {});
const ease = (k) => k * k * (3 - 2 * k);

function burst(x, y, color, n = 16, speed = 130) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    ui.fx.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + Math.random() * 3.5, color, t: 0, life: 0.55 + Math.random() * 0.4,
    });
  }
}
function floater(col, row, text, color, big = false) {
  const { x, y } = tileCenter(col, row);
  ui.fx.floaters.push({ x, y: y - 48, text, color, big, t: 0, life: big ? 1.5 : 1.15 });
}
function ring(col, row, color, r = 90) {
  const { x, y } = tileCenter(col, row);
  ui.fx.rings.push({ x, y, color, r, t: 0, life: 0.55 });
}

async function slide(u, path) {
  for (let i = 1; i < path.length; i++) {
    const from = { px: u.px, py: u.py };
    const to = path[i];
    sfx.step();
    await tween(0.14, (k) => {
      u.px = from.px + (to.col - from.px) * ease(k);
      u.py = from.py + (to.row - from.py) * ease(k);
    });
    u.col = to.col; u.row = to.row;
  }
  u.px = u.col; u.py = u.row;
}

async function projectile(from, to, color) {
  const a = tileCenter(from.col, from.row);
  const b = tileCenter(to.col, to.row);
  const pr = { x: a.x, y: a.y - 16, vx: 0, vy: 0, color };
  ui.fx.projectiles.push(pr);
  await tween(0.28, (k) => {
    const e = ease(k);
    pr.x = a.x + (b.x - a.x) * e;
    pr.y = (a.y - 16) + (b.y - 16 - (a.y - 16)) * e - Math.sin(k * Math.PI) * 26;
    pr.vx = (b.x - a.x) * 3; pr.vy = (b.y - a.y) * 3;
  });
  ui.fx.projectiles = ui.fx.projectiles.filter((p) => p !== pr);
}

function hurt(u, dmg, color = '#ffd9c9') {
  u.hp -= dmg;
  u.flash = 0.22;
  floater(u.col, u.row, `−${dmg}`, color);
  ring(u.col, u.row, u.side === 'foe' ? '#ffd9c9' : '#e07840', 46);
  const { x, y } = tileCenter(u.col, u.row);
  burst(x, y - 8, u.side === 'foe' ? '#c9c2b4' : '#e07840', 14);
  if (u.hp <= 0 && u.alive) {
    u.hp = 0; u.alive = false; u.deadT = 0;
    sfx.death();
    burst(x, y, '#8a8172', 28, 180);
    ring(u.col, u.row, u.side === 'foe' ? '#d9a441' : '#c84b3c', 70);
    if (u.side === 'foe') {
      ui.gold += u.gold;
      ui.stats.kills++;
      ui.stats.goldEarned += u.gold;
      floater(u.col, u.row, `Felled! +${u.gold} g`, '#d9a441', true);
      sfx.coin();
      log(`${u.name} falls. +${u.gold} gold to the war chest.`);
    } else {
      floater(u.col, u.row, `${u.name} falls`, '#ffb59a', true);
      log(`${u.name} has fallen.`);
    }
  } else if (checkEnrage(u)) {
    sfx.enrage();
    ui.shake = Math.max(ui.shake, 0.8);
    floater(u.col, u.row, 'ENRAGED', '#ff7a3d', true);
    ring(u.col, u.row, '#ff7a3d', 110);
    log('The Cinder Brute enrages: +2 attack, +1 move. Finish it fast.');
  }
}

// One full exchange: attacker strikes, splash if Sella, counter if earned.
// opts carries Piercing Shot's bonus / no-counter through the forecast.
async function strike(attacker, target, opts = {}) {
  const f = forecast(state, attacker, target, opts);
  const ranged = dist(attacker, target) > 1;
  if (ranged) {
    if (opts.pierce) sfx.pierce();
    else if (attacker.kind === 'sella') sfx.ember();
    else if (attacker.kind === 'spitter') sfx.spit();
    else sfx.bow();
    await projectile(attacker, target,
      attacker.kind === 'sella' ? '#ff9a4d' : attacker.side === 'hero' ? '#f2e8d5' : '#c9a86a');
  } else {
    const dx = Math.sign(target.col - attacker.col) * 16;
    const dy = Math.sign(target.row - attacker.row) * 16;
    await tween(0.12, (k) => { attacker.lungeDx = dx * ease(k); attacker.lungeDy = dy * ease(k); });
    if (attacker.kind === 'sella') sfx.ember(); else sfx.sword();
    await tween(0.15, (k) => { attacker.lungeDx = dx * (1 - ease(k)); attacker.lungeDy = dy * (1 - ease(k)); });
    attacker.lungeDx = 0; attacker.lungeDy = 0;
  }
  ui.shake = Math.max(ui.shake, f.kills ? 0.75 : 0.35);
  hurt(target, f.dmg, f.flank ? '#ffe2b0' : '#ffd9c9');
  if (f.flank) floater(attacker.col, attacker.row, 'Flanked!', '#ffe2b0');
  log(`${attacker.name} hits ${target.name} for ${f.dmg}${f.notes.length ? ` (${f.notes.join(', ')})` : ''}.`);
  // Sella's Ember Nova splashes enemies standing beside her target.
  if (attacker.kind === 'sella' && !opts.nova) {
    for (const u of [...state.units]) {
      if (u.alive && u.side === 'foe' && u !== target && dist(u, target) === 1) {
        hurt(u, 3, '#ffb59a');
        log(`Ember Nova scorches ${u.name} for 3.`);
      }
    }
  }
  await wait(f.kills ? 0.42 : 0.26); // a beat of hit-stop on a kill
  if (target.alive && f.counter != null && canHit(state, target, attacker)) {
    const back = dist(target, attacker) > 1;
    if (back) {
      sfx.bow();
      await projectile(target, attacker, target.side === 'hero' ? '#f2e8d5' : '#c9a86a');
    } else {
      sfx.sword();
      const dx = Math.sign(attacker.col - target.col) * 14;
      const dy = Math.sign(attacker.row - target.row) * 14;
      await tween(0.11, (k) => { target.lungeDx = dx * ease(k); target.lungeDy = dy * ease(k); });
      await tween(0.13, (k) => { target.lungeDx = dx * (1 - ease(k)); target.lungeDy = dy * (1 - ease(k)); });
      target.lungeDx = 0; target.lungeDy = 0;
    }
    hurt(attacker, f.counter);
    log(`${target.name} counters ${attacker.name} for ${f.counter}.`);
    await wait(0.24);
  }
}

async function mend(healer, ally) {
  sfx.heal();
  const amount = Math.min(healer.heal, ally.maxHp - ally.hp);
  ally.hp += amount;
  const { x, y } = tileCenter(ally.col, ally.row);
  burst(x, y - 16, '#8fbf6a', 18, 80);
  floater(ally.col, ally.row, `+${amount} HP`, '#b8e29a');
  log(`${healer.name} mends ${ally.name} for ${amount}.`);
  await wait(0.4);
}

// --- specials ---------------------------------------------------------------
function specialTargets(hero) {
  const sp = hero.special;
  const tiles = new Set();
  if (!sp) return tiles;
  if (sp.target === 'foe') {
    for (const u of foesOf(state)) {
      const d = dist(hero, u);
      if (d >= sp.minR && d <= sp.maxR) tiles.add(u.col + ',' + u.row);
    }
  } else if (sp.target === 'tile') {
    for (let c = 0; c < 9; c++) for (let r = 0; r < 7; r++) {
      if (Math.abs(c - hero.col) + Math.abs(r - hero.row) <= sp.maxR) tiles.add(c + ',' + r);
    }
  }
  return tiles;
}

async function useSpecial(hero, tile) {
  const sp = hero.special;
  coachActed();
  ui.busy = true;
  ui.targeting = null; ui.targetTiles = null;
  hero.acted = true; hero.moved = true;
  hero.cd = Math.max(1, sp.cd - bonus.cd);
  ui.reach = null; ui.path = null; ui.undoSnapshot = null;
  if (hero.kind === 'bram') {
    sfx.shield();
    for (const u of heroesOf(state)) {
      if (u === hero || dist(u, hero) === 1) {
        u.guard = 1;
        ring(u.col, u.row, '#7fb2d9', 62);
        floater(u.col, u.row, 'Guarded', '#bcd9f2');
      }
    }
    log('Shield Wall: Bram and his neighbours take 3 less damage this round.');
    await wait(0.5);
  } else if (hero.kind === 'tobin') {
    sfx.sanctuary();
    for (const u of heroesOf(state)) {
      const amount = Math.min(sp.heal, u.maxHp - u.hp);
      u.hp += amount;
      ring(u.col, u.row, '#8fbf6a', 62);
      if (amount > 0) floater(u.col, u.row, `+${amount} HP`, '#b8e29a');
    }
    log('Sanctuary: every keeper recovers 6 HP.');
    await wait(0.55);
  } else if (hero.kind === 'wren' && tile) {
    const target = unitAt(state, tile.col, tile.row);
    if (target) {
      log(`Wren looses a Piercing Shot at ${target.name}.`);
      await strike(hero, target, { bonus: sp.bonus, noCounter: true, pierce: true });
    }
  } else if (hero.kind === 'sella' && tile) {
    sfx.nova();
    ui.shake = Math.max(ui.shake, 0.85);
    ring(tile.col, tile.row, '#ff7a3d', 130);
    const { x, y } = tileCenter(tile.col, tile.row);
    burst(x, y, '#ff9a4d', 42, 220);
    const victims = foesOf(state).filter((u) =>
      Math.abs(u.col - tile.col) + Math.abs(u.row - tile.row) <= 1);
    log(`Kindled Nova bursts over ${victims.length} foe${victims.length === 1 ? '' : 's'}.`);
    for (const u of victims) hurt(u, sp.dmg, '#ffb59a');
    await wait(0.55);
  }
  ui.busy = false;
  refreshTactics();
  selectNext(hero);
  await afterAction();
}

function armSpecial(hero) {
  if (!hero || hero.acted || hero.cd > 0 || ui.busy) { sfx.deny(); return; }
  const sp = hero.special;
  if (sp.target === 'self') { useSpecial(hero, null); return; }
  ui.targeting = hero.kind === 'sella' ? 'nova' : 'pierce';
  ui.targetTiles = specialTargets(hero);
  if (ui.targetTiles.size === 0) {
    ui.targeting = null; ui.targetTiles = null;
    sfx.deny();
    log(`${sp.name}: no target in reach. Move first, then loose it.`);
    return;
  }
  sfx.select();
  log(`${sp.name}: ${sp.text}`);
}

// --- opening coach ----------------------------------------------------------
// One suggested first move: as far toward the host as Bram can get without
// standing in the danger zone, preferring pinewood cover. It teaches move,
// hand-over and end turn by doing, then gets out of the way for good.
function coachFirstTile(hero) {
  const reach = reachable(state, hero);
  const danger = dangerTiles(state);
  let best = null;
  for (const key of reach.keys()) {
    const [col, row] = key.split(',').map(Number);
    if (col === hero.col && row === hero.row) continue;
    const nearest = Math.min(...foesOf(state).map((f) => Math.abs(f.col - col) + Math.abs(f.row - row)));
    const cover = (TERRAIN[tileAt(state, col, row)] || {}).cover || 0;
    const score = (danger.has(key) ? 100 : 0) + nearest * 4 - cover * 3 - col;
    if (!best || score < best.score) best = { col, row, score };
  }
  return best;
}

function coachActed() {
  if (ui.coach === 1 || ui.coach === 2) { ui.coach = 3; ui.coachTile = null; }
}

// --- flow -----------------------------------------------------------------
function startStage(index, carriedHp) {
  state = newBattle(index, bonus, carriedHp, ui.difficulty);
  ui.screen = 'battle';
  ui.reach = null; ui.path = null; ui.undoSnapshot = null; ui.hoverTile = null;
  ui.targeting = null; ui.targetTiles = null;
  stageStart = {
    hp: Object.fromEntries(state.units.filter((u) => u.side === 'hero').map((u) => [u.kind, u.hp])),
    gold: ui.gold,
  };
  log(`${state.stage.name}. ${state.stage.brief}`);
  banner(`Stage ${index + 1}`, state.stage.name);
  sfx.banner();
  refreshTactics();
  select(heroesOf(state)[0] || null);
  ui.coach = index === 0 && state.selected ? 1 : 0;
  ui.coachTile = ui.coach === 1 ? coachFirstTile(state.selected) : null;
}

function startGame() {
  bonus = { atk: 0, hp: 0, move: 0, cd: 0 };
  ui.danger = true; // readable board from the first order; D turns it off
  ui.gold = 40;
  ui.stats = { turns: 0, kills: 0, goldEarned: 0 };
  ui.wonGame = false;
  ui.rank = null;
  startStage(0, null);
}

async function afterAction() {
  checkEnd(state);
  if (state.phase === 'won') {
    ui.busy = true;
    const parBonus = state.turn <= state.stage.par ? 25 : 0;
    if (parBonus) {
      ui.gold += parBonus;
      ui.stats.goldEarned += parBonus;
      log(`Held in ${state.turn} turns — par is ${state.stage.par}. +${parBonus} gold.`);
    }
    banner('Stand held', parBonus ? `Under par — +${parBonus} gold` : state.stage.name);
    for (const u of heroesOf(state)) {
      const { x, y } = tileCenter(u.col, u.row);
      burst(x, y - 24, '#d9a441', 20, 110);
      ring(u.col, u.row, '#d9a441', 64);
    }
    await wait(1.15);
    if (state.stageIndex >= STAGES.length - 1) {
      ui.wonGame = true;
      ui.rank = finalRank(ui.stats, heroesOf(state).length, ui.difficulty);
      ui.screen = 'end';
      sfx.win();
    } else {
      ui.screen = 'shop';
      sfx.coin();
      log(`${state.stage.name} held. The war chest holds ${ui.gold} gold.`);
    }
    ui.busy = false;
  } else if (state.phase === 'lost') {
    ui.busy = true;
    banner('The banner falls', 'Every keeper is down', true);
    sfx.lose();
    await wait(1.6);
    ui.wonGame = false;
    ui.screen = 'end';
    ui.busy = false;
  }
}

async function enemyPhase() {
  ui.coach = 0; ui.coachTile = null;
  ui.busy = true;
  state.selected = null; ui.reach = null; ui.path = null; ui.undoSnapshot = null;
  ui.targeting = null; ui.targetTiles = null;
  state.phase = 'enemy';
  banner('The ash moves', `Turn ${state.turn}`, true);
  sfx.foeBanner();
  await wait(0.9);
  for (const foe of [...foesOf(state)]) {
    if (!foe.alive || heroesOf(state).length === 0) continue;
    const plan = planFoe(state, foe);
    if (plan.path.length > 1) await slide(foe, plan.path);
    if (plan.target && plan.target.alive && canHit(state, foe, plan.target)) {
      await strike(foe, plan.target);
      checkEnd(state);
      if (state.phase === 'lost') break;
    } else {
      await wait(0.1);
    }
  }
  ui.busy = false;
  if (state.phase === 'lost') { await afterAction(); return; }
  state.turn++;
  ui.stats.turns++;
  state.phase = 'player';
  for (const u of state.units) {
    u.moved = false; u.acted = false;
    if (u.guard > 0) u.guard--;
    if (u.side === 'hero' && u.cd > 0) u.cd--;
  }
  const arrived = spawnWave(state, bonus);
  banner('Your move', `Turn ${state.turn}`);
  sfx.banner();
  log(`Turn ${state.turn}. Your move.`);
  if (arrived.length) {
    sfx.arrive();
    for (const u of arrived) {
      ring(u.col, u.row, '#c84b3c', 80);
      floater(u.col, u.row, 'Reinforcements', '#ffb59a');
    }
    log(`More ash pours in: ${arrived.map((u) => u.name).join(', ')}.`);
    await wait(0.6);
  }
  refreshTactics();
  select(heroesOf(state).find((u) => !u.acted) || null);
}

function select(u) {
  state.selected = u;
  ui.targeting = null; ui.targetTiles = null;
  ui.reach = u && !u.moved && !u.acted ? reachable(state, u) : null;
  ui.path = null;
  if (u) sfx.select();
}

// After a hero acts, hand control to the next ready keeper automatically.
function selectNext(after) {
  const heroes = state.units.filter((u) => u.side === 'hero');
  const start = after ? heroes.indexOf(after) : -1;
  for (let i = 1; i <= heroes.length; i++) {
    const u = heroes[(start + i) % heroes.length];
    if (u.alive && !u.acted) { select(u); return; }
  }
  select(after && after.alive ? after : null);
}

async function playerAttack(hero, target) {
  coachActed();
  ui.busy = true;
  hero.acted = true; hero.moved = true;
  ui.reach = null; ui.path = null; ui.undoSnapshot = null;
  await strike(hero, target);
  ui.busy = false;
  refreshTactics();
  selectNext(hero);
  await afterAction();
}

async function playerMend(healer, ally) {
  coachActed();
  ui.busy = true;
  healer.acted = true; healer.moved = true;
  ui.reach = null; ui.path = null; ui.undoSnapshot = null;
  await mend(healer, ally);
  ui.busy = false;
  refreshTactics();
  selectNext(healer);
}

async function playerMove(hero, col, row) {
  const path = pathTo(ui.reach, col, row);
  ui.undoSnapshot = { uid: hero.uid, col: hero.col, row: hero.row };
  ui.busy = true;
  hero.moved = true;
  ui.reach = null; ui.path = null;
  sfx.move();
  await slide(hero, path);
  ui.busy = false;
  if (ui.coach === 1) { ui.coach = 2; ui.coachTile = null; }
  log(`${hero.name} moves.`);
  refreshTactics();
}

function buy(item) {
  if (ui.gold < item.price) { sfx.deny(); return; }
  ui.gold -= item.price;
  const party = state.units.filter((u) => u.side === 'hero');
  if (item.id === 'dressing') {
    for (const u of party) if (u.alive) u.hp = Math.min(u.maxHp, u.hp + 12);
  } else if (item.id === 'sharpen') {
    bonus.atk += 1;
    for (const u of party) u.atk += 1;
  } else if (item.id === 'banner') {
    bonus.hp += 3;
    for (const u of party) { u.maxHp += 3; if (u.alive) u.hp += 3; }
  } else if (item.id === 'boots') {
    bonus.move += 1;
    for (const u of party) u.move += 1;
  } else if (item.id === 'kindling') {
    bonus.cd += 1;
  }
  sfx.coin();
  log(`${item.name} bought for ${item.price} gold.`);
}

function marchOn() {
  const carried = Object.fromEntries(
    state.units.filter((u) => u.side === 'hero')
      .map((u) => [u.kind, u.alive ? u.hp : Math.ceil(u.maxHp / 2)]));
  startStage(state.stageIndex + 1, carried);
}

// --- input ----------------------------------------------------------------
function toGame(ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (ev.clientX - rect.left) / rect.width * W,
    y: (ev.clientY - rect.top) / rect.height * H,
  };
}
function tileFromPoint(p) {
  const col = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const row = Math.floor((p.y - BOARD.y) / BOARD.tile);
  return col >= 0 && col < 9 && row >= 0 && row < 7 ? { col, row } : null;
}

canvas.addEventListener('mousemove', (ev) => {
  ui.mouse = toGame(ev);
  ui.hoverTile = tileFromPoint(ui.mouse);
  const sel = state.selected;
  ui.path = sel && ui.reach && ui.hoverTile && !sel.moved &&
    ui.reach.has(ui.hoverTile.col + ',' + ui.hoverTile.row)
    ? pathTo(ui.reach, ui.hoverTile.col, ui.hoverTile.row)
    : null;
  const overButton = buttonsFor(ui, state).some((b) =>
    ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w && ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h);
  canvas.style.cursor = overButton ? 'pointer' : 'default';
});

canvas.addEventListener('click', async (ev) => {
  const p = toGame(ev);
  ui.mouse = p;
  for (const b of buttonsFor(ui, state)) {
    if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
    if (ui.showHow && b.id !== 'closehow') return;
    if (b.id === 'closehow') { ui.showHow = false; return; }
    if (b.id === 'how') { ui.showHow = true; return; }
    if (b.id.startsWith('diff:')) {
      ui.difficulty = b.id.slice(5);
      state = newBattle(0, bonus, null, ui.difficulty);
      sfx.select();
      return;
    }
    if (b.id === 'start' || b.id === 'again') { startGame(); return; }
    if (b.id === 'mute') {
      ui.muted = !ui.muted; setMuted(ui.muted); return;
    }
    if (b.id === 'danger') {
      ui.danger = !ui.danger;
      refreshTactics();
      sfx.select();
      return;
    }
    if (ui.busy) return;
    if (b.id === 'endturn' && state.phase === 'player') { await enemyPhase(); return; }
    if (b.id === 'special' && state.selected) { armSpecial(state.selected); return; }
    if (b.id === 'wait' && state.selected && !state.selected.acted) {
      coachActed();
      const done = state.selected;
      done.acted = true; done.moved = true;
      ui.reach = null; ui.path = null; ui.undoSnapshot = null;
      log(`${done.name} waits.`);
      refreshTactics();
      selectNext(done);
      return;
    }
    if (b.id === 'undo' && ui.undoSnapshot && state.selected) {
      const u = state.selected;
      u.col = ui.undoSnapshot.col; u.row = ui.undoSnapshot.row;
      u.px = u.col; u.py = u.row; u.moved = false;
      ui.undoSnapshot = null;
      select(u);
      log(`${u.name} steps back.`);
      refreshTactics();
      return;
    }
    if (b.id === 'restart') {
      ui.gold = stageStart.gold;
      startStage(state.stageIndex, stageStart.hp);
      return;
    }
    if (b.id.startsWith('buy:')) {
      buy(SHOP.find((i) => i.id === b.id.slice(4)));
      return;
    }
    if (b.id === 'march') { marchOn(); return; }
    return;
  }
  if (ui.screen !== 'battle' || ui.busy || state.phase !== 'player' || ui.showHow) return;
  const tile = tileFromPoint(p);
  if (!tile) return;
  const clicked = unitAt(state, tile.col, tile.row);
  const sel = state.selected;

  if (ui.targeting && sel) {
    if (ui.targetTiles && ui.targetTiles.has(tile.col + ',' + tile.row)) {
      await useSpecial(sel, tile);
    } else {
      ui.targeting = null; ui.targetTiles = null;
      log('Special cancelled.');
    }
    return;
  }
  if (sel && !sel.acted && clicked && clicked.side === 'foe' && canHit(state, sel, clicked)) {
    await playerAttack(sel, clicked);
    return;
  }
  if (sel && !sel.acted && sel.heal && clicked && clicked.side === 'hero' &&
      clicked.hp < clicked.maxHp && dist(sel, clicked) <= 2 && clicked !== sel) {
    await playerMend(sel, clicked);
    return;
  }
  if (clicked && clicked.side === 'hero') {
    select(clicked === sel ? null : clicked);
    return;
  }
  if (sel && !sel.moved && !sel.acted && ui.reach && ui.reach.has(tile.col + ',' + tile.row) &&
      !(tile.col === sel.col && tile.row === sel.row)) {
    await playerMove(sel, tile.col, tile.row);
    return;
  }
  if (clicked && clicked.side === 'foe') {
    ui.hoverTile = tile;
    sfx.select();
    return;
  }
  select(null);
});

window.addEventListener('keydown', async (ev) => {
  const key = ev.key.toLowerCase();
  if (key === 'm') { ui.muted = !ui.muted; setMuted(ui.muted); }
  if (ev.key === 'Escape') {
    ui.showHow = false;
    if (ui.targeting) { ui.targeting = null; ui.targetTiles = null; }
    else select(null);
  }
  if (key === 'd' && ui.screen === 'battle') {
    ui.danger = !ui.danger;
    refreshTactics();
  }
  if (ui.screen === 'title' && (ev.key === 'Enter' || ev.key === ' ')) startGame();
  if (ui.screen === 'battle' && !ui.busy && state.phase === 'player') {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); await enemyPhase(); }
    if (key === 'w' && state.selected && !state.selected.acted) {
      coachActed();
      const done = state.selected;
      done.acted = true; done.moved = true;
      ui.reach = null; ui.path = null; ui.undoSnapshot = null;
      selectNext(done);
    }
    if (key === 's' && state.selected) armSpecial(state.selected);
    if (ev.key === 'Tab') {
      ev.preventDefault();
      selectNext(state.selected);
    }
  }
});

// --- screenshot staging (?shot=title|play|attack|shop) ---------------------
function stageShot(name) {
  ui.coach = 0; ui.coachTile = null;
  if (name === 'title') return;
  if (name === 'win') {
    bonus = { atk: 1, hp: 3, move: 0, cd: 0 };
    ui.gold = 58;
    state = newBattle(2, bonus, null, ui.difficulty);
    for (const u of state.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
    state.units.find((u) => u.kind === 'bram').hp = 19;
    state.units.find((u) => u.kind === 'sella').hp = 9;
    ui.stats = { turns: 19, kills: 22, goldEarned: 368 };
    ui.wonGame = true;
    ui.rank = finalRank(ui.stats, 4, ui.difficulty);
    ui.screen = 'end';
    return;
  }
  if (name === 'shop') {
    state = newBattle(0, bonus, null, ui.difficulty);
    for (const u of state.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
    state.units.find((u) => u.kind === 'bram').hp = 18;
    state.units.find((u) => u.kind === 'wren').hp = 11;
    state.units.find((u) => u.kind === 'sella').hp = 16;
    state.units.find((u) => u.kind === 'tobin').hp = 20;
    ui.gold = 96;
    ui.screen = 'shop';
    return;
  }
  const stageIndex = name === 'attack' ? 2 : 0;
  state = newBattle(stageIndex, bonus, null, ui.difficulty);
  ui.screen = 'battle';
  state.turn = name === 'attack' ? 4 : 2;
  ui.gold = name === 'attack' ? 74 : 52;
  const put = (kind, col, row, hp) => {
    const u = state.units.find((v) => v.kind === kind);
    u.col = col; u.row = row; u.px = col; u.py = row;
    if (hp != null) u.hp = hp;
    return u;
  };
  if (name === 'play') {
    put('bram', 3, 3, 24);
    const wren = put('wren', 4, 1, 18); // on the hill: +1 range, +1 attack
    put('sella', 2, 4, 13);
    put('tobin', 3, 5, 20);
    const husks = state.units.filter((u) => u.kind === 'husk');
    husks[0].col = 6; husks[0].row = 2; husks[0].px = 6; husks[0].py = 2; husks[0].hp = 8;
    husks[1].col = 6; husks[1].row = 4; husks[1].px = 6; husks[1].py = 4;
    ui.danger = true; // cover shows the danger zone doing its job
    select(wren);
    ui.hoverTile = { col: 6, row: 2 };
    ui.path = ui.reach && ui.reach.has('5,1') ? pathTo(ui.reach, 5, 1) : null;
    log('Wren takes the hill. The husk is in range — danger zone on.');
  } else {
    const bram = put('bram', 6, 3, 21);
    put('wren', 4, 1, 14);
    const sella = put('sella', 5, 5, 12);
    sella.cd = 0;
    put('tobin', 7, 4, 17); // beside the brute: Bram attacks with a flank
    const brute = state.units.find((u) => u.kind === 'brute');
    brute.hp = 14;
    brute.enraged = true; brute.atk += 2; brute.move += 1;
    const husk = state.units.find((u) => u.kind === 'husk' && u.col === 5);
    husk.col = 5; husk.row = 2; husk.px = 5; husk.py = 2;
    const wraiths = state.units.filter((u) => u.kind === 'wraith');
    wraiths[0].hp = 5;
    select(bram);
    bram.moved = true; ui.reach = null;
    ui.hoverTile = { col: brute.col, row: brute.row };
    const { x, y } = tileCenter(brute.col, brute.row);
    burst(x, y - 10, '#ff9a4d', 12, 95);
    log('Bram faces the enraged brute. Tobin at its side means a flank.');
  }
  refreshTactics();
}

const params = new URLSearchParams(location.search);
if (params.has('shot')) stageShot(params.get('shot'));
else refreshTactics();
window.__emberBanner = { ui, get state() { return state; }, startGame };

// --- main loop -------------------------------------------------------------
function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * scale * dpr);
  canvas.height = Math.round(H * scale * dpr);
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * scale}px`;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.onUpdate(k);
    if (k >= 1) { tweens.splice(i, 1); tw.resolve(); }
  }
  for (const u of state.units) {
    if (u.flash > 0) u.flash -= dt;
    if (!u.alive) u.deadT += dt;
  }
  for (const p of ui.fx.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
  }
  ui.fx.particles = ui.fx.particles.filter((p) => p.t < p.life);
  for (const f of ui.fx.floaters) { f.t += dt; f.y -= 34 * dt; }
  ui.fx.floaters = ui.fx.floaters.filter((f) => f.t < f.life);
  for (const r of ui.fx.rings) r.t += dt;
  ui.fx.rings = ui.fx.rings.filter((r) => r.t < r.life);
  if (ui.banner) ui.banner.t += dt;
  if (ui.shake > 0) ui.shake = Math.max(0, ui.shake - dt * 2.2);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx, state, ui, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
