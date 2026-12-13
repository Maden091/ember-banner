// Ember Banner — input, animation, and the turn loop.
// Rules live in engine.js, drawing in render.js; this file conducts.

import { STAGES, SHOP } from './data.js';
import {
  newBattle, reachable, pathTo, forecast, canHit, planFoe, checkEnd,
  unitAt, heroesOf, foesOf, dist,
} from './engine.js';
import { draw, buttonsFor, BOARD, W, H, tileCenter } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const ui = {
  screen: 'title', // title | battle | shop | end
  showHow: false, busy: false, muted: false, wonGame: false,
  gold: 40, mouse: null, hoverTile: null, reach: null,
  undoSnapshot: null, banner: null, shake: 0,
  fx: { particles: [], floaters: [], projectiles: [] },
  stats: { turns: 0, kills: 0, goldEarned: 0 },
};
let bonus = { atk: 0, hp: 0, move: 0 };
let state = newBattle(0, bonus);
let stageStart = null; // {hp: {kind: hp}, gold} for Restart stage

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}

function banner(text, sub, foe = false) {
  ui.banner = { text, sub, foe, t: 0, life: 1.5 };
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
function floater(col, row, text, color) {
  const { x, y } = tileCenter(col, row);
  ui.fx.floaters.push({ x, y: y - 46, text, color, t: 0, life: 1.15 });
}

async function slide(u, path) {
  for (let i = 1; i < path.length; i++) {
    const from = { px: u.px, py: u.py };
    const to = path[i];
    sfx.step();
    await tween(0.15, (k) => {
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
  const pr = { x: a.x, y: a.y - 14, vx: 0, vy: 0, color };
  ui.fx.projectiles.push(pr);
  await tween(0.3, (k) => {
    const e = ease(k);
    pr.x = a.x + (b.x - a.x) * e;
    pr.y = (a.y - 14) + (b.y - 14 - (a.y - 14)) * e - Math.sin(k * Math.PI) * 26;
    pr.vx = (b.x - a.x) * 3; pr.vy = (b.y - a.y) * 3;
  });
  ui.fx.projectiles = ui.fx.projectiles.filter((p) => p !== pr);
}

function hurt(u, dmg, color = '#ffd9c9') {
  u.hp -= dmg;
  u.flash = 0.22;
  floater(u.col, u.row, `−${dmg}`, color);
  const { x, y } = tileCenter(u.col, u.row);
  burst(x, y - 8, u.side === 'foe' ? '#c9c2b4' : '#e07840', 14);
  if (u.hp <= 0 && u.alive) {
    u.hp = 0; u.alive = false; u.deadT = 0;
    sfx.death();
    burst(x, y, '#8a8172', 26, 170);
    if (u.side === 'foe') {
      ui.gold += u.gold;
      ui.stats.kills++;
      ui.stats.goldEarned += u.gold;
      floater(u.col, u.row, `+${u.gold} g`, '#d9a441');
      sfx.coin();
      log(`${u.name} falls. +${u.gold} gold to the war chest.`);
    } else {
      log(`${u.name} has fallen.`);
    }
  }
}

// One full exchange: attacker strikes, splash if Sella, counter if earned.
async function strike(attacker, target) {
  const f = forecast(state, attacker, target);
  const ranged = dist(attacker, target) > 1;
  if (ranged) {
    if (attacker.kind === 'sella') sfx.ember();
    else if (attacker.kind === 'spitter') sfx.spit();
    else sfx.bow();
    await projectile(attacker, target,
      attacker.kind === 'sella' ? '#ff9a4d' : attacker.side === 'hero' ? '#f2e8d5' : '#c9a86a');
  } else {
    const dx = Math.sign(target.col - attacker.col) * 16;
    const dy = Math.sign(target.row - attacker.row) * 16;
    await tween(0.13, (k) => { attacker.lungeDx = dx * ease(k); attacker.lungeDy = dy * ease(k); });
    if (attacker.kind === 'sella') sfx.ember(); else sfx.sword();
    await tween(0.16, (k) => { attacker.lungeDx = dx * (1 - ease(k)); attacker.lungeDy = dy * (1 - ease(k)); });
    attacker.lungeDx = 0; attacker.lungeDy = 0;
  }
  ui.shake = Math.max(ui.shake, f.kills ? 0.7 : 0.35);
  hurt(target, f.dmg);
  log(`${attacker.name} hits ${target.name} for ${f.dmg}${f.notes.length ? ` (${f.notes.join(', ')})` : ''}.`);
  // Sella's Ember Nova splashes enemies standing beside her target.
  if (attacker.kind === 'sella') {
    for (const u of state.units) {
      if (u.alive && u.side === 'foe' && u !== target && dist(u, target) === 1) {
        hurt(u, 3, '#ffb59a');
        log(`Ember Nova scorches ${u.name} for 3.`);
      }
    }
  }
  await wait(0.28);
  if (target.alive && f.counter != null && canHit(state, target, attacker)) {
    const back = dist(target, attacker) > 1;
    if (back) {
      sfx.bow();
      await projectile(target, attacker, target.side === 'hero' ? '#f2e8d5' : '#c9a86a');
    } else {
      sfx.sword();
      const dx = Math.sign(attacker.col - target.col) * 14;
      const dy = Math.sign(attacker.row - target.row) * 14;
      await tween(0.12, (k) => { target.lungeDx = dx * ease(k); target.lungeDy = dy * ease(k); });
      await tween(0.14, (k) => { target.lungeDx = dx * (1 - ease(k)); target.lungeDy = dy * (1 - ease(k)); });
      target.lungeDx = 0; target.lungeDy = 0;
    }
    hurt(attacker, f.counter);
    log(`${target.name} counters ${attacker.name} for ${f.counter}.`);
    await wait(0.25);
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

// --- flow -----------------------------------------------------------------
function startStage(index, carriedHp) {
  state = newBattle(index, bonus, carriedHp);
  ui.screen = 'battle';
  ui.reach = null; ui.undoSnapshot = null; ui.hoverTile = null;
  stageStart = {
    hp: Object.fromEntries(state.units.filter((u) => u.side === 'hero').map((u) => [u.kind, u.hp])),
    gold: ui.gold,
  };
  log(`${state.stage.name}. ${state.stage.brief}`);
  banner(`Stage ${index + 1}`, state.stage.name);
  sfx.banner();
}

function startGame() {
  bonus = { atk: 0, hp: 0, move: 0 };
  ui.gold = 40;
  ui.stats = { turns: 0, kills: 0, goldEarned: 0 };
  ui.wonGame = false;
  startStage(0, null);
}

async function afterAction() {
  checkEnd(state);
  if (state.phase === 'won') {
    ui.busy = true;
    await wait(0.7);
    if (state.stageIndex >= STAGES.length - 1) {
      ui.wonGame = true;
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
  ui.busy = true;
  state.selected = null; ui.reach = null; ui.undoSnapshot = null;
  state.phase = 'enemy';
  banner('The ash moves', `Turn ${state.turn}`, true);
  sfx.foeBanner();
  await wait(1.0);
  for (const foe of foesOf(state)) {
    if (!foe.alive || heroesOf(state).length === 0) continue;
    const plan = planFoe(state, foe);
    if (plan.path.length > 1) await slide(foe, plan.path);
    if (plan.target && plan.target.alive && canHit(state, foe, plan.target)) {
      await strike(foe, plan.target);
      checkEnd(state);
      if (state.phase === 'lost') break;
    } else {
      await wait(0.12);
    }
  }
  ui.busy = false;
  if (state.phase === 'lost') { await afterAction(); return; }
  state.turn++;
  ui.stats.turns++;
  state.phase = 'player';
  for (const u of state.units) { u.moved = false; u.acted = false; }
  banner('Your move', `Turn ${state.turn}`);
  sfx.banner();
  log(`Turn ${state.turn}. Your move.`);
}

function select(u) {
  state.selected = u;
  ui.reach = u && !u.moved && !u.acted ? reachable(state, u) : null;
  if (u) sfx.select();
}

async function playerAttack(hero, target) {
  ui.busy = true;
  hero.acted = true; hero.moved = true;
  ui.reach = null; ui.undoSnapshot = null;
  await strike(hero, target);
  ui.busy = false;
  select(hero.alive ? hero : null);
  await afterAction();
}

async function playerMend(healer, ally) {
  ui.busy = true;
  healer.acted = true; healer.moved = true;
  ui.reach = null; ui.undoSnapshot = null;
  await mend(healer, ally);
  ui.busy = false;
  select(healer);
}

async function playerMove(hero, col, row) {
  const reach = ui.reach;
  const path = pathTo(reach, col, row);
  ui.undoSnapshot = { uid: hero.uid, col: hero.col, row: hero.row };
  ui.busy = true;
  hero.moved = true;
  ui.reach = null;
  sfx.move();
  await slide(hero, path);
  ui.busy = false;
  log(`${hero.name} moves.`);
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
  const overButton = buttonsFor(ui).some((b) =>
    ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w && ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h);
  canvas.style.cursor = overButton ? 'pointer' : 'default';
});

canvas.addEventListener('click', async (ev) => {
  const p = toGame(ev);
  ui.mouse = p;
  // Buttons first.
  for (const b of buttonsFor(ui)) {
    if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) continue;
    if (ui.showHow && b.id !== 'closehow') return;
    if (b.id === 'closehow') { ui.showHow = false; return; }
    if (b.id === 'how') { ui.showHow = true; return; }
    if (b.id === 'start' || b.id === 'again') { startGame(); return; }
    if (b.id === 'mute') {
      ui.muted = !ui.muted; setMuted(ui.muted); return;
    }
    if (ui.busy) return;
    if (b.id === 'endturn' && state.phase === 'player') { await enemyPhase(); return; }
    if (b.id === 'wait' && state.selected && !state.selected.acted) {
      state.selected.acted = true; state.selected.moved = true;
      ui.reach = null; ui.undoSnapshot = null;
      log(`${state.selected.name} waits.`);
      return;
    }
    if (b.id === 'undo' && ui.undoSnapshot && state.selected) {
      const u = state.selected;
      u.col = ui.undoSnapshot.col; u.row = ui.undoSnapshot.row;
      u.px = u.col; u.py = u.row; u.moved = false;
      ui.undoSnapshot = null;
      select(u);
      log(`${u.name} steps back.`);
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
    // Inspect an enemy in the panel without losing the selection.
    ui.hoverTile = tile;
    sfx.select();
    return;
  }
  select(null);
});

window.addEventListener('keydown', async (ev) => {
  if (ev.key === 'm' || ev.key === 'M') { ui.muted = !ui.muted; setMuted(ui.muted); }
  if (ev.key === 'Escape') { ui.showHow = false; select(null); }
  if (ui.screen === 'title' && (ev.key === 'Enter' || ev.key === ' ')) startGame();
  if (ui.screen === 'battle' && !ui.busy && state.phase === 'player') {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); await enemyPhase(); }
    if ((ev.key === 'w' || ev.key === 'W') && state.selected && !state.selected.acted) {
      state.selected.acted = true; state.selected.moved = true;
      ui.reach = null; ui.undoSnapshot = null;
    }
  }
});

// --- screenshot staging (?shot=title|play|attack|win) ---------------------
function stageShot(name) {
  if (name === 'title') return;
  if (name === 'win') {
    bonus = { atk: 1, hp: 3, move: 0 };
    ui.gold = 58;
    state = newBattle(2, bonus);
    for (const u of state.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
    state.units.find((u) => u.kind === 'bram').hp = 19;
    state.units.find((u) => u.kind === 'sella').hp = 9;
    ui.stats = { turns: 14, kills: 19, goldEarned: 312 };
    ui.wonGame = true;
    ui.screen = 'end';
    return;
  }
  if (name === 'shop') {
    state = newBattle(0, bonus);
    for (const u of state.units) if (u.side === 'foe') { u.alive = false; u.hp = 0; }
    state.units.find((u) => u.kind === 'bram').hp = 18;
    state.units.find((u) => u.kind === 'wren').hp = 11;
    state.units.find((u) => u.kind === 'sella').hp = 16;
    state.units.find((u) => u.kind === 'tobin').hp = 20;
    ui.gold = 96;
    ui.screen = 'shop';
    return;
  }
  // play / attack: a battle already in motion on stage 1 / stage 3.
  const stageIndex = name === 'attack' ? 2 : 0;
  state = newBattle(stageIndex, bonus);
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
    select(wren);
    ui.hoverTile = { col: 6, row: 2 };
    log('Wren takes the hill. The husk is in range.');
  } else {
    const bram = put('bram', 6, 3, 21);
    put('wren', 4, 1, 14);
    put('sella', 5, 5, 12);
    put('tobin', 7, 4, 17); // beside the brute: Bram attacks with a flank
    const brute = state.units.find((u) => u.kind === 'brute');
    brute.hp = 17;
    const husk = state.units.find((u) => u.kind === 'husk' && u.col === 5);
    husk.col = 5; husk.row = 2; husk.px = 5; husk.py = 2;
    const wraiths = state.units.filter((u) => u.kind === 'wraith');
    wraiths[0].hp = 5;
    select(bram);
    bram.moved = true; ui.reach = null;
    ui.hoverTile = { col: brute.col, row: brute.row };
    const { x, y } = tileCenter(brute.col, brute.row);
    burst(x, y - 10, '#ff9a4d', 10, 90);
    log('Bram faces the brute. Tobin at its side means a flank.');
  }
}

const params = new URLSearchParams(location.search);
if (params.has('shot')) stageShot(params.get('shot'));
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
  if (ui.banner) ui.banner.t += dt;
  if (ui.shake > 0) ui.shake = Math.max(0, ui.shake - dt * 2.2);
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx, state, ui, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
