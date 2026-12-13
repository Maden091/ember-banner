// Ember Banner — all drawing. Flat colours, code-drawn units and terrain,
// no images, no gradients. The board is never covered by HUD: the top bar,
// right panel and bottom strip sit outside the 9x7 grid.

import { COLS, ROWS, TERRAIN, SHOP } from './data.js';
import { tileAt, unitAt, heroesOf, foesOf, forecast, canHit, rangeBand } from './engine.js';

export const W = 1280;
export const H = 800;
export const BOARD = { x: 36, y: 88, tile: 80 };
BOARD.w = COLS * BOARD.tile;
BOARD.h = ROWS * BOARD.tile;
export const PANEL = { x: 784, y: 88, w: 460, h: 688 };

const INK = '#211d18';
const PANEL_BG = '#2e2a23';
const PANEL_EDGE = '#4a4234';
const CREAM = '#f2e8d5';
const MUTED = '#b8ab90';
const EMBER = '#e07840';
const GOLD = '#d9a441';
const RED = '#c84b3c';
const GREEN = '#8fbf6a';
const BLUE = '#7fb2d9';

export const tileCenter = (c, r) => ({
  x: BOARD.x + c * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + r * BOARD.tile + BOARD.tile / 2,
});

export function buttonsFor(ui) {
  const btns = [];
  if (ui.screen === 'title') {
    btns.push({ id: 'start', x: 96, y: 560, w: 300, h: 64, label: 'Raise the banner', primary: true });
    btns.push({ id: 'how', x: 416, y: 560, w: 220, h: 64, label: 'How to play' });
  } else if (ui.screen === 'battle') {
    btns.push({ id: 'endturn', x: 1004, y: 14, w: 150, h: 40, label: 'End turn', primary: true });
    btns.push({ id: 'mute', x: 1162, y: 14, w: 94, h: 40, label: ui.muted ? 'Muted' : 'Sound on', small: true });
    btns.push({ id: 'wait', x: 36, y: 700, w: 170, h: 52, label: 'Wait (done)' });
    btns.push({ id: 'undo', x: 222, y: 700, w: 190, h: 52, label: 'Undo move' });
    btns.push({ id: 'restart', x: 428, y: 700, w: 190, h: 52, label: 'Restart stage' });
  } else if (ui.screen === 'shop') {
    SHOP.forEach((item, i) => {
      btns.push({ id: 'buy:' + item.id, x: 300, y: 300 + i * 92, w: 680, h: 76, label: item.name, item });
    });
    btns.push({ id: 'march', x: 490, y: 684, w: 300, h: 60, label: 'March on', primary: true });
  } else if (ui.screen === 'end') {
    btns.push({ id: 'again', x: 490, y: 600, w: 300, h: 64, label: 'Play again', primary: true });
  }
  if (ui.showHow) btns.push({ id: 'closehow', x: 880, y: 640, w: 200, h: 56, label: 'Back', primary: true });
  return btns;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = CREAM, weight = 600, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lh = 24, weight = 500) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, yy, size, color, weight);
      line = word; yy += lh;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color, weight);
  return yy + lh;
}

// Deterministic per-tile decoration so the board does not shimmer.
function hash(c, r, salt) {
  let n = (c * 374761393 + r * 668265263 + salt * 974634) >>> 0;
  n = (n ^ (n >> 13)) * 1274126177 >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function drawTerrain(ctx, state, t) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = BOARD.x + c * BOARD.tile, y = BOARD.y + r * BOARD.tile;
      const code = tileAt(state, c, r);
      const checker = (c + r) % 2 === 0;
      if (code === '~') {
        ctx.fillStyle = checker ? '#48748f' : '#426c86';
        ctx.fillRect(x, y, BOARD.tile, BOARD.tile);
        ctx.strokeStyle = 'rgba(220,240,250,0.5)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
          const wy = y + 24 + i * 32 + Math.sin(t * 1.6 + c + r + i * 2) * 2;
          ctx.beginPath();
          ctx.moveTo(x + 10, wy);
          ctx.quadraticCurveTo(x + 28, wy - 6, x + 44, wy);
          ctx.quadraticCurveTo(x + 58, wy + 5, x + 70, wy);
          ctx.stroke();
        }
      } else if (code === 'H') {
        ctx.fillStyle = checker ? '#9a8557' : '#927d52';
        ctx.fillRect(x, y, BOARD.tile, BOARD.tile);
        ctx.strokeStyle = 'rgba(70,54,28,0.55)';
        ctx.lineWidth = 2;
        for (const rad of [26, 17, 8]) {
          ctx.beginPath();
          ctx.ellipse(x + 40, y + 44, rad, rad * 0.55, 0, Math.PI, 0);
          ctx.stroke();
        }
        ctx.fillStyle = '#6d5a36';
        ctx.beginPath();
        ctx.moveTo(x + 40, y + 12); ctx.lineTo(x + 46, y + 24); ctx.lineTo(x + 34, y + 24);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = code === 'F'
          ? (checker ? '#4c6440' : '#46603c')
          : (checker ? '#6d7f4e' : '#657a49');
        ctx.fillRect(x, y, BOARD.tile, BOARD.tile);
        // grass flecks
        ctx.strokeStyle = 'rgba(30,42,22,0.35)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const gx = x + 10 + hash(c, r, i) * 58;
          const gy = y + 14 + hash(c, r, i + 9) * 52;
          ctx.beginPath();
          ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 7);
          ctx.moveTo(gx + 6, gy); ctx.lineTo(gx + 10, gy - 6);
          ctx.stroke();
        }
        if (code === 'F') {
          for (const [ox, oy, s] of [[24, 30, 1], [52, 22, 0.8], [40, 52, 0.9]]) {
            drawPine(ctx, x + ox, y + oy, s);
          }
        }
        if (code === '#') {
          ctx.fillStyle = '#7d7668';
          ctx.fillRect(x + 12, y + 34, 22, 34);
          ctx.fillRect(x + 44, y + 22, 24, 46);
          ctx.fillStyle = '#948b78';
          ctx.fillRect(x + 12, y + 34, 22, 6);
          ctx.fillRect(x + 44, y + 22, 24, 6);
          ctx.strokeStyle = 'rgba(40,36,28,0.6)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 12, y + 34, 22, 34);
          ctx.strokeRect(x + 44, y + 22, 24, 46);
          ctx.beginPath();
          ctx.moveTo(x + 52, y + 28); ctx.lineTo(x + 58, y + 44); ctx.lineTo(x + 52, y + 58);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(24,20,14,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, BOARD.tile - 1, BOARD.tile - 1);
    }
  }
  ctx.strokeStyle = '#171410';
  ctx.lineWidth = 4;
  ctx.strokeRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
}

function drawPine(ctx, x, y, s) {
  ctx.fillStyle = '#4a3620';
  ctx.fillRect(x - 2.5 * s, y + 12 * s, 5 * s, 9 * s);
  ctx.fillStyle = '#2e4a2c';
  for (let i = 0; i < 3; i++) {
    const w = (22 - i * 5) * s, top = y - 18 * s + i * 11 * s;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + w / 2, top + 18 * s);
    ctx.lineTo(x - w / 2, top + 18 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawGlyph(ctx, glyph, x, y, s, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3 * s;
  ctx.lineCap = 'round';
  if (glyph === 'shield') {
    ctx.beginPath();
    ctx.moveTo(x, y - 10 * s);
    ctx.lineTo(x + 8 * s, y - 6 * s); ctx.lineTo(x + 8 * s, y + 2 * s);
    ctx.quadraticCurveTo(x + 8 * s, y + 9 * s, x, y + 12 * s);
    ctx.quadraticCurveTo(x - 8 * s, y + 9 * s, x - 8 * s, y + 2 * s);
    ctx.lineTo(x - 8 * s, y - 6 * s);
    ctx.closePath(); ctx.stroke();
  } else if (glyph === 'bow') {
    ctx.beginPath();
    ctx.arc(x - 2 * s, y, 11 * s, -1.15, 1.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 3.5 * s, y - 10 * s); ctx.lineTo(x + 3.5 * s, y + 10 * s);
    ctx.moveTo(x - 8 * s, y); ctx.lineTo(x + 9 * s, y);
    ctx.stroke();
  } else if (glyph === 'flame') {
    ctx.beginPath();
    ctx.moveTo(x, y - 13 * s);
    ctx.quadraticCurveTo(x + 9 * s, y - 2 * s, x + 6 * s, y + 6 * s);
    ctx.quadraticCurveTo(x + 3 * s, y + 12 * s, x, y + 12 * s);
    ctx.quadraticCurveTo(x - 7 * s, y + 10 * s, x - 6 * s, y + 2 * s);
    ctx.quadraticCurveTo(x - 5 * s, y - 5 * s, x, y - 13 * s);
    ctx.fill();
  } else if (glyph === 'cross') {
    ctx.fillRect(x - 3 * s, y - 11 * s, 6 * s, 22 * s);
    ctx.fillRect(x - 9 * s, y - 4 * s, 18 * s, 6 * s);
  } else if (glyph === 'claw') {
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * s, y - 9 * s);
      ctx.quadraticCurveTo(x + dx * s + 3 * s, y, x + dx * s - 2 * s, y + 11 * s);
      ctx.stroke();
    }
  } else if (glyph === 'spit') {
    for (const [dx, dy, rad] of [[-6, 4, 4.5], [4, -4, 6], [7, 7, 3.5]]) {
      ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, rad * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (glyph === 'wisp') {
    ctx.beginPath();
    ctx.moveTo(x, y - 12 * s);
    ctx.quadraticCurveTo(x + 10 * s, y - 4 * s, x + 6 * s, y + 8 * s);
    ctx.lineTo(x + 2 * s, y + 4 * s); ctx.lineTo(x - 2 * s, y + 10 * s);
    ctx.lineTo(x - 6 * s, y + 4 * s);
    ctx.quadraticCurveTo(x - 10 * s, y - 4 * s, x, y - 12 * s);
    ctx.fill();
  } else if (glyph === 'horn') {
    ctx.beginPath();
    ctx.moveTo(x - 12 * s, y - 10 * s);
    ctx.quadraticCurveTo(x - 4 * s, y + 2 * s, x, y + 2 * s);
    ctx.quadraticCurveTo(x + 4 * s, y + 2 * s, x + 12 * s, y - 10 * s);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y + 7 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnit(ctx, u, t, ui) {
  const cx = BOARD.x + u.px * BOARD.tile + BOARD.tile / 2 + (u.lungeDx || 0);
  const cy = BOARD.y + u.py * BOARD.tile + BOARD.tile / 2 + (u.lungeDy || 0);
  const bob = u.alive && !u.acted ? Math.sin(t * 2.4 + u.uid * 1.7) * 1.6 : 0;
  ctx.save();
  if (!u.alive) ctx.globalAlpha = Math.max(0, 1 - u.deadT * 1.6);
  // shadow
  ctx.fillStyle = 'rgba(18,16,10,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 30, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  const dim = u.side === 'hero' && u.acted && ui.screen === 'battle';
  // cloak / body
  ctx.fillStyle = u.flash > 0 ? '#ffffff' : u.color;
  ctx.beginPath();
  ctx.moveTo(cx - 21, cy + 30);
  ctx.quadraticCurveTo(cx - 20, cy - 8, cx - 11, cy - 16);
  ctx.lineTo(cx + 11, cy - 16);
  ctx.quadraticCurveTo(cx + 20, cy - 8, cx + 21, cy + 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
  // belt / hem
  ctx.fillStyle = u.dark;
  ctx.fillRect(cx - 19, cy + 20, 38, 6);
  // head
  ctx.fillStyle = u.flash > 0 ? '#fff' : (u.side === 'hero' ? '#e6c39a' : '#3c3f47');
  ctx.beginPath(); ctx.arc(cx, cy - 24 + bob, 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.5)'; ctx.stroke();
  if (u.side === 'hero') {
    // hood / helm arc in class colour
    ctx.strokeStyle = u.dark;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy - 25 + bob, 12, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#33291c';
    ctx.beginPath();
    ctx.arc(cx - 4.5, cy - 23 + bob, 1.8, 0, Math.PI * 2);
    ctx.arc(cx + 4.5, cy - 23 + bob, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // ember eyes
    ctx.fillStyle = '#ff9a4d';
    ctx.beginPath();
    ctx.arc(cx - 4.5, cy - 24 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(cx + 4.5, cy - 24 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (u.kind === 'brute') {
      ctx.strokeStyle = '#2c211c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 30 + bob); ctx.quadraticCurveTo(cx - 20, cy - 40 + bob, cx - 17, cy - 48 + bob);
      ctx.moveTo(cx + 10, cy - 30 + bob); ctx.quadraticCurveTo(cx + 20, cy - 40 + bob, cx + 17, cy - 48 + bob);
      ctx.stroke();
    }
  }
  drawGlyph(ctx, u.glyph, cx, cy + 2, 0.95, u.side === 'hero' ? 'rgba(33,26,16,0.85)' : 'rgba(240,220,190,0.9)');
  if (dim) {
    ctx.fillStyle = 'rgba(24,22,18,0.45)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 2, 26, 36, 0, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'done', cx, cy - 44, 13, MUTED, 700, 'center');
  }
  ctx.restore();
  if (u.alive) {
    // HP bar with numbers — readable at a glance, dark pill behind
    const w = 52, x = cx - w / 2, y = cy + 34;
    ctx.fillStyle = 'rgba(18,15,11,0.85)';
    rr(ctx, x - 3, y - 3, w + 6, 15, 7); ctx.fill();
    ctx.fillStyle = '#4a4234';
    rr(ctx, x, y, w, 9, 4); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? GREEN : GOLD) : RED;
    if (frac > 0) { rr(ctx, x, y, Math.max(8, w * frac), 9, 4); ctx.fill(); }
    text(ctx, `${u.hp}`, cx, y + 5, 11, '#fff', 700, 'center');
  }
}

function drawHighlights(ctx, state, ui, t) {
  const sel = state.selected;
  if (ui.screen !== 'battle' || state.phase !== 'player' || !sel || ui.busy) return;
  if (ui.reach && !sel.moved) {
    for (const k of ui.reach.keys()) {
      const [c, r] = k.split(',').map(Number);
      if (c === sel.col && r === sel.row) continue;
      const { x, y } = tileCenter(c, r);
      ctx.fillStyle = 'rgba(180,220,255,0.28)';
      ctx.fillRect(BOARD.x + c * BOARD.tile + 3, BOARD.y + r * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
      ctx.fillStyle = 'rgba(240,250,255,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // attackable / healable targets get a pulsing ring
  for (const u of state.units) {
    if (!u.alive || u === sel) continue;
    const foe = u.side === 'foe' && canHit(state, sel, u);
    const mend = sel.heal && u.side === 'hero' && u.hp < u.maxHp &&
      Math.abs(u.col - sel.col) + Math.abs(u.row - sel.row) <= 2;
    if (!foe && !mend) continue;
    const { x, y } = tileCenter(u.col, u.row);
    const pulse = 30 + Math.sin(t * 5) * 3;
    ctx.strokeStyle = foe ? RED : GREEN;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y + 2, pulse, 0, Math.PI * 2); ctx.stroke();
    if (foe) {
      const f = forecast(state, sel, u);
      ctx.fillStyle = 'rgba(24,18,14,0.9)';
      rr(ctx, x - 34, y - 58, 68, 24, 12); ctx.fill();
      text(ctx, f.kills ? `−${f.dmg}  KO` : `−${f.dmg}`, x, y - 46, 15, f.kills ? GOLD : '#ffd9c9', 700, 'center');
    }
  }
  const { x, y } = tileCenter(sel.col, sel.row);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  rr(ctx, BOARD.x + sel.col * BOARD.tile + 3, BOARD.y + sel.row * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6, 8);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 52); ctx.lineTo(x + 9, y - 52); ctx.lineTo(x, y - 40);
  ctx.closePath(); ctx.fill();
}

function drawButton(ctx, b, ui) {
  const hover = ui.mouse && ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w &&
    ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h;
  const disabled = b.disabled;
  ctx.fillStyle = disabled ? '#3a352c' : b.primary ? (hover ? '#c9642f' : EMBER) : (hover ? '#453d30' : PANEL_BG);
  rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
  ctx.strokeStyle = b.primary && !disabled ? '#8a451f' : PANEL_EDGE;
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.small ? 16 : b.h >= 60 ? 24 : 19,
    disabled ? '#8a7f68' : b.primary ? '#fff7ea' : CREAM, 700, 'center');
}

function drawTopBar(ctx, state, ui) {
  ctx.fillStyle = '#26221c';
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = EMBER;
  ctx.fillRect(0, 68, W, 3);
  // little banner mark
  ctx.fillStyle = GOLD;
  ctx.fillRect(34, 14, 4, 40);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(38, 15); ctx.lineTo(72, 22); ctx.lineTo(38, 32);
  ctx.closePath(); ctx.fill();
  drawGlyph(ctx, 'flame', 49, 23, 0.55, '#ffe2b0');
  text(ctx, 'EMBER BANNER', 86, 34, 27, CREAM, 700);
  if (state && ui.screen !== 'title') {
    text(ctx, `Stage ${state.stageIndex + 1} of 3 — ${state.stage.name}`, 340, 34, 20, MUTED, 600);
    const phaseLabel = ui.screen === 'shop' ? 'War chest'
      : state.phase === 'player' ? `Turn ${state.turn} · your move`
      : state.phase === 'enemy' ? `Turn ${state.turn} · ash moves`
      : state.phase === 'won' ? 'Stage won' : 'Stage lost';
    ctx.fillStyle = 'rgba(18,15,11,0.7)';
    rr(ctx, 700, 16, 210, 36, 18); ctx.fill();
    text(ctx, phaseLabel, 805, 35, 17, state.phase === 'enemy' ? '#ffb59a' : '#cfe6b8', 700, 'center');
    ctx.fillStyle = 'rgba(18,15,11,0.7)';
    rr(ctx, 922, 16, 72, 36, 18); ctx.fill();
    text(ctx, `${ui.gold} g`, 958, 35, 17, GOLD, 700, 'center');
  }
}

function unitCard(ctx, u, x, y, w, title) {
  ctx.fillStyle = PANEL_BG;
  rr(ctx, x, y, w, 140, 12); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = u.color;
  rr(ctx, x + 16, y + 16, 54, 54, 10); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 43, y + 43, 1.5, u.side === 'hero' ? 'rgba(33,26,16,0.9)' : 'rgba(240,220,190,0.95)');
  text(ctx, title, x + 84, y + 26, 15, MUTED, 700);
  text(ctx, `${u.name} · ${u.cls}`, x + 84, y + 52, 24, CREAM, 700);
  const band = u.minR === u.maxR ? `${u.minR}` : `${u.minR}–${u.maxR}`;
  text(ctx, `HP ${u.hp}/${u.maxHp}    ATK ${u.atk}    DEF ${u.def}    Move ${u.move}    Range ${band}`,
    x + 16, y + 92, 18, CREAM, 600);
  wrap(ctx, u.trait, x + 16, y + 118, w - 32, 16, MUTED, 21);
}

function drawPanel(ctx, state, ui) {
  const { x, y, w } = PANEL;
  ctx.fillStyle = '#28241e';
  rr(ctx, x, y, w, PANEL.h, 14); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  let cy = y + 18;
  const sel = state.selected;
  const hoverUnit = ui.hoverTile ? unitAt(state, ui.hoverTile.col, ui.hoverTile.row) : null;

  if (sel) {
    unitCard(ctx, sel, x + 16, cy, w - 32, sel.acted ? 'Selected · done for this turn' : 'Selected');
    cy += 152;
  } else if (hoverUnit) {
    unitCard(ctx, hoverUnit, x + 16, cy, w - 32, hoverUnit.side === 'hero' ? 'Hero' : 'Enemy');
    cy += 152;
  } else {
    text(ctx, state.stage.name, x + 20, cy + 16, 25, CREAM, 700);
    cy = wrap(ctx, state.stage.brief, x + 20, cy + 48, w - 40, 18, MUTED, 25) + 6;
    cy = wrap(ctx, 'Click a hero, click a blue tile to move, then click a ringed enemy to attack. '
      + 'Damage is exact — the forecast never lies.', x + 20, cy, w - 40, 17, CREAM, 24) + 8;
  }

  // Forecast when hovering a target the selected hero can hit or mend.
  const target = hoverUnit && sel && hoverUnit !== sel ? hoverUnit : null;
  if (target && target.side === 'foe' && canHit(state, sel, target) && !sel.acted) {
    const f = forecast(state, sel, target);
    ctx.fillStyle = '#3a2c22';
    rr(ctx, x + 16, cy, w - 32, 118, 12); ctx.fill();
    ctx.strokeStyle = EMBER; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'Forecast', x + 32, cy + 24, 16, EMBER, 700);
    text(ctx, `${sel.name} hits ${target.name} for ${f.dmg}${f.kills ? ' — a kill' : ''}`,
      x + 32, cy + 54, 20, CREAM, 700);
    const counterLine = f.kills ? 'No counterattack. It falls.'
      : f.counter != null ? `Counterattack: ${target.name} hits back for ${f.counter}.`
      : 'No counterattack from that range.';
    text(ctx, counterLine, x + 32, cy + 82, 17, MUTED, 600);
    if (f.notes.length) text(ctx, f.notes.join(' · '), x + 32, cy + 104, 15, GOLD, 600);
    cy += 132;
  } else if (target && target.side === 'hero' && sel.heal && !sel.acted) {
    ctx.fillStyle = '#2c3826';
    rr(ctx, x + 16, cy, w - 32, 84, 12); ctx.fill();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `Mend ${target.name} for ${Math.min(sel.heal, target.maxHp - target.hp)} HP`,
      x + 32, cy + 32, 20, CREAM, 700);
    text(ctx, 'Click to heal. Tobin cannot attack after mending.', x + 32, cy + 60, 16, MUTED, 600);
    cy += 98;
  } else if (ui.hoverTile) {
    const code = tileAt(state, ui.hoverTile.col, ui.hoverTile.row);
    const terr = TERRAIN[code];
    const desc = code === 'F' ? 'Costs 2 to enter. Whoever stands here takes 2 less damage.'
      : code === 'H' ? 'Costs 2 to enter. Ranged units here get +1 range and +1 attack.'
      : code === '~' ? 'Impassable. The ford is where the road crosses.'
      : code === '#' ? 'Impassable ruins. Good to flank around.'
      : 'Open ground. No tricks.';
    text(ctx, terr.name, x + 20, cy + 12, 19, CREAM, 700);
    cy = wrap(ctx, desc, x + 20, cy + 40, w - 40, 16, MUTED, 22) + 8;
  }

  // Roster: heroes in full rows, the ash host in compact two-column chips,
  // so the whole panel fits without the log ever overlapping it.
  text(ctx, 'Your banner', x + 20, cy + 10, 16, MUTED, 700);
  cy += 28;
  for (const u of state.units.filter((v) => v.side === 'hero')) {
    rosterRow(ctx, u, x + 16, cy, w - 32);
    cy += 36;
  }
  cy += 4;
  text(ctx, `Ash host · ${foesOf(state).length} left`, x + 20, cy + 10, 16, MUTED, 700);
  cy += 28;
  const foes = state.units.filter((v) => v.side === 'foe');
  foes.forEach((u, i) => {
    const fx = x + 16 + (i % 2) * ((w - 32) / 2);
    const fy = cy + Math.floor(i / 2) * 32;
    foeChip(ctx, u, fx, fy, (w - 32) / 2 - 8);
  });
  cy += Math.ceil(foes.length / 2) * 32 + 6;

  // Battle log below the roster, only as many lines as truly fit.
  const bottom = y + PANEL.h - 16;
  const room = Math.floor((bottom - cy - 30) / 22);
  if (room >= 1) {
    ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 16, cy + 2); ctx.lineTo(x + w - 16, cy + 2); ctx.stroke();
    text(ctx, 'Battle log', x + 20, cy + 18, 15, MUTED, 700);
    const lines = state.log.slice(-Math.min(3, room));
    lines.forEach((line, i) => {
      text(ctx, line, x + 20, cy + 42 + i * 22, 15,
        i === lines.length - 1 ? CREAM : MUTED, 500);
    });
  }
}

function rosterRow(ctx, u, x, y, w) {
  ctx.save();
  if (!u.alive) ctx.globalAlpha = 0.42;
  ctx.fillStyle = u.color;
  rr(ctx, x, y, 30, 30, 7); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 15, y + 15, 0.8, u.side === 'hero' ? 'rgba(33,26,16,0.9)' : 'rgba(240,220,190,0.95)');
  text(ctx, u.name, x + 42, y + 16, 17, CREAM, 600);
  const bw = 150, bx = x + w - bw - 64;
  ctx.fillStyle = '#453d30';
  rr(ctx, bx, y + 8, bw, 13, 6); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'hero' ? GREEN : RED;
  if (frac > 0) { rr(ctx, bx, y + 8, Math.max(10, bw * frac), 13, 6); ctx.fill(); }
  text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'fallen', x + w - 4, y + 16, 16, MUTED, 600, 'right');
  ctx.restore();
}

function foeChip(ctx, u, x, y, w) {
  ctx.save();
  if (!u.alive) ctx.globalAlpha = 0.4;
  ctx.fillStyle = u.color;
  rr(ctx, x, y, 26, 26, 6); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 13, y + 13, 0.7, 'rgba(240,220,190,0.95)');
  text(ctx, u.name.replace('Ash ', '').replace('Cinder ', '').replace('Pale ', ''),
    x + 34, y + 14, 15.5, CREAM, 600);
  text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'fallen', x + w - 2, y + 14, 15, MUTED, 600, 'right');
  ctx.restore();
}

function drawBottom(ctx, state, ui) {
  const hint = ui.busy ? 'The ash host moves…'
    : state.phase !== 'player' ? ''
    : !state.selected ? 'Click a hero to give orders. Every hero moves and acts once per turn.'
    : state.selected.acted ? `${state.selected.name} is done. Pick another hero, or end the turn.`
    : state.selected.moved ? 'Now click a ringed enemy to attack, an ally to mend, or Wait.'
    : 'Click a blue tile to move — or attack from here if a target is ringed.';
  ctx.fillStyle = 'rgba(18,15,11,0.82)';
  rr(ctx, 36, 660, 720, 32, 16); ctx.fill();
  text(ctx, hint, 396, 677, 17, '#f6ecd8', 600, 'center');
}

function drawFx(ctx, ui) {
  for (const p of ui.fx.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of ui.fx.projectiles) {
    ctx.strokeStyle = pr.color;
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pr.x - pr.vx * 0.03, pr.y - pr.vy * 0.03);
    ctx.lineTo(pr.x, pr.y);
    ctx.stroke();
    ctx.fillStyle = pr.color;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of ui.fx.floaters) {
    const a = Math.max(0, 1 - f.t / f.life);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(18,15,11,0.85)';
    const wdt = f.text.length * 13 + 22;
    rr(ctx, f.x - wdt / 2, f.y - 17, wdt, 34, 17); ctx.fill();
    text(ctx, f.text, f.x, f.y + 1, 21, f.color, 700, 'center');
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, ui) {
  if (!ui.banner || ui.banner.t > ui.banner.life) return;
  const k = ui.banner.t / ui.banner.life;
  const alpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ui.banner.foe ? 'rgba(58,32,26,0.94)' : 'rgba(44,52,34,0.94)';
  rr(ctx, 156, 330, 480, 92, 14); ctx.fill();
  ctx.strokeStyle = ui.banner.foe ? RED : GREEN;
  ctx.lineWidth = 3; ctx.stroke();
  text(ctx, ui.banner.text, 396, 362, 36, CREAM, 700, 'center');
  if (ui.banner.sub) text(ctx, ui.banner.sub, 396, 396, 18, MUTED, 600, 'center');
  ctx.restore();
}

function drawTitle(ctx, state, ui, t) {
  drawTerrain(ctx, state, t);
  for (const u of state.units) drawUnit(ctx, u, t, ui);
  ctx.fillStyle = 'rgba(24,20,15,0.55)';
  ctx.fillRect(0, 71, W, H - 71);
  // Title block, opaque, left — the staged battle shows on the right.
  ctx.fillStyle = '#2b2620';
  rr(ctx, 64, 120, 640, 560, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(110, 168); ctx.lineTo(196, 186); ctx.lineTo(110, 208);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = GOLD; ctx.fillRect(104, 160, 6, 92);
  drawGlyph(ctx, 'flame', 140, 187, 1.1, '#ffe2b0');
  text(ctx, 'EMBER BANNER', 96, 292, 64, CREAM, 700);
  text(ctx, 'A turn-based tactics game in three stands', 98, 336, 23, GOLD, 600);
  wrap(ctx, 'Four banner-keepers against the ash host. Move on the grid, flank for +2, '
    + 'take the pinewood for cover and the hill for reach — damage is exact, '
    + 'so every loss is a decision you made.', 98, 386, 560, 20, MUTED, 29);
  const lines = [
    'Knight, archer, ember mage, field cleric — each moves and acts once a turn',
    'Exact damage forecast, counterattacks, flanking, terrain cover',
    'Three stages, a war chest, and a shop between stands',
  ];
  lines.forEach((line, i) => {
    ctx.fillStyle = EMBER;
    ctx.beginPath(); ctx.arc(108, 468 + i * 32, 5, 0, Math.PI * 2); ctx.fill();
    text(ctx, line, 128, 469 + i * 32, 18, CREAM, 500);
  });
  // The four keepers, as cards on the right so the title screen is composed
  // across the full width instead of leaving the panel side empty.
  const heroes = state.units.filter((u) => u.side === 'hero');
  heroes.forEach((u, i) => {
    const cx = 828, cyy = 120 + i * 142;
    ctx.fillStyle = '#2b2620';
    rr(ctx, cx, cyy, 388, 126, 14); ctx.fill();
    ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = u.color;
    rr(ctx, cx + 18, cyy + 18, 56, 56, 10); ctx.fill();
    drawGlyph(ctx, u.glyph, cx + 46, cyy + 46, 1.55, 'rgba(33,26,16,0.9)');
    text(ctx, `${u.name} · ${u.cls}`, cx + 90, cyy + 36, 23, CREAM, 700);
    text(ctx, `HP ${u.maxHp} · ATK ${u.atk} · Move ${u.move} · Range ${u.minR === u.maxR ? u.minR : u.minR + '–' + u.maxR}`,
      cx + 90, cyy + 64, 16.5, GOLD, 600);
    wrap(ctx, u.trait, cx + 18, cyy + 96, 352, 15.5, MUTED, 20);
  });
}

function drawHow(ctx) {
  ctx.fillStyle = 'rgba(20,17,13,0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 240, 90, 800, 620, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'How to play', 300, 140, 38, CREAM, 700);
  const rows = [
    ['Your turn', 'Click a hero. Blue tiles are where they can move (forest and hills cost 2). '
      + 'Then click a red-ringed enemy to attack, or Wait. Each hero acts once; End turn when all are done.'],
    ['Exact damage', 'No dice. Attack − armour − pinewood cover, +2 if an ally already stands beside '
      + 'your target (flanking), +1 from a hill for ranged units. The panel forecasts every blow, '
      + 'including the counterattack.'],
    ['The four', 'Bram the knight shields adjacent allies. Wren shoots 2–3 tiles, farther from a hill. '
      + 'Sella splashes ember onto enemies beside her target. Tobin mends an ally for 9 instead of attacking.'],
    ['The ash host', 'Husks shamble, spitters lob cinders from 2 tiles, wraiths run down the wounded, '
      + 'and the brute is a wall. They go for kills, then the cleric. Read them and bait them.'],
    ['Winning', 'Clear all three stages. Kills pay gold into the war chest; between stages, spend it '
      + 'on healing, sharper blades, a stronger banner, or marching boots.'],
  ];
  let y = 196;
  for (const [head, body] of rows) {
    text(ctx, head, 300, y, 21, GOLD, 700);
    y = wrap(ctx, body, 300, y + 30, 680, 18, MUTED, 25) + 18;
  }
}

function drawShop(ctx, state, ui) {
  ctx.fillStyle = 'rgba(20,17,13,0.72)';
  ctx.fillRect(0, 71, W, H - 71);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 260, 110, 760, 660, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `${state.stage.name} — held`, 640, 156, 36, CREAM, 700, 'center');
  text(ctx, `The war chest holds ${ui.gold} gold. Spend it before the next stand.`,
    640, 194, 19, MUTED, 600, 'center');
  // party state line
  const party = state.units.filter((u) => u.side === 'hero')
    .map((u) => `${u.name} ${u.hp}/${u.maxHp}`).join('    ');
  ctx.fillStyle = 'rgba(18,15,11,0.7)';
  rr(ctx, 340, 226, 600, 40, 20); ctx.fill();
  text(ctx, party, 640, 247, 18, '#cfe6b8', 600, 'center');
  for (const b of buttonsFor(ui).filter((v) => v.item)) {
    const item = b.item;
    const afford = ui.gold >= item.price;
    const hover = ui.mouse && ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w &&
      ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h;
    ctx.fillStyle = afford ? (hover ? '#453a2a' : '#383126') : '#2e2a23';
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = afford ? GOLD : PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, item.name, b.x + 24, b.y + 26, 23, afford ? CREAM : MUTED, 700);
    text(ctx, item.text, b.x + 24, b.y + 54, 17, MUTED, 500);
    ctx.fillStyle = 'rgba(18,15,11,0.75)';
    rr(ctx, b.x + b.w - 110, b.y + 18, 86, 40, 20); ctx.fill();
    text(ctx, `${item.price} g`, b.x + b.w - 67, b.y + 39, 19, afford ? GOLD : '#8a7f68', 700, 'center');
  }
}

function drawEnd(ctx, state, ui, t) {
  drawTerrain(ctx, state, t);
  for (const u of state.units) if (u.alive) drawUnit(ctx, u, t, ui);
  ctx.fillStyle = 'rgba(20,17,13,0.66)';
  ctx.fillRect(0, 71, W, H - 71);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 340, 180, 600, 500, 18); ctx.fill();
  ctx.strokeStyle = ui.wonGame ? GOLD : RED; ctx.lineWidth = 3; ctx.stroke();
  drawGlyph(ctx, 'flame', 640, 268, 2.6, ui.wonGame ? EMBER : '#6e6252');
  text(ctx, ui.wonGame ? 'The banner still burns' : 'The banner has fallen',
    640, 356, 44, CREAM, 700, 'center');
  wrap(ctx, ui.wonGame
    ? 'Three stands, and the ash is only ash again. Bram is already asking about soup.'
    : 'The ash takes the field. The forecast was honest; the plan was not. Raise the banner again.',
    440, 410, 400, 20, MUTED, 29);
  // wrap() is left-aligned; recentre by hand for the stats line below.
  const stats = `Turns taken ${ui.stats.turns} · foes felled ${ui.stats.kills} · gold earned ${ui.stats.goldEarned} g`;
  ctx.fillStyle = 'rgba(18,15,11,0.75)';
  rr(ctx, 420, 500, 440, 44, 22); ctx.fill();
  text(ctx, stats, 640, 523, 18, GOLD, 600, 'center');
}

export function draw(ctx, state, ui, t) {
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (ui.shake > 0) {
    const s = ui.shake * 8;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (ui.screen === 'title') {
    drawTitle(ctx, state, ui, t);
  } else if (ui.screen === 'end') {
    drawEnd(ctx, state, ui, t);
  } else {
    drawTerrain(ctx, state, t);
    drawHighlights(ctx, state, ui, t);
    if (ui.hoverTile && ui.screen === 'battle') {
      ctx.strokeStyle = 'rgba(255,246,224,0.85)';
      ctx.lineWidth = 3;
      rr(ctx, BOARD.x + ui.hoverTile.col * BOARD.tile + 2, BOARD.y + ui.hoverTile.row * BOARD.tile + 2,
        BOARD.tile - 4, BOARD.tile - 4, 8);
      ctx.stroke();
    }
    const sorted = [...state.units].sort((a, b) => a.py - b.py);
    for (const u of sorted) if (u.alive || u.deadT < 0.7) drawUnit(ctx, u, t, ui);
    if (ui.screen !== 'shop') drawPanel(ctx, state, ui);
    if (ui.screen === 'battle') drawBottom(ctx, state, ui);
    if (ui.screen === 'shop') drawShop(ctx, state, ui);
  }
  drawFx(ctx, ui);
  drawBanner(ctx, ui);
  ctx.restore();
  drawTopBar(ctx, state, ui);
  for (const b of buttonsFor(ui)) {
    if (b.item) continue; // shop rows draw themselves
    if (ui.screen === 'battle' && b.id === 'endturn') b.disabled = ui.busy || state.phase !== 'player';
    if (ui.screen === 'battle' && (b.id === 'wait' || b.id === 'undo')) {
      b.disabled = ui.busy || !state.selected || state.selected.acted ||
        (b.id === 'undo' && !ui.undoSnapshot);
    }
    drawButton(ctx, b, ui);
  }
  if (ui.showHow) drawHow(ctx);
  if (ui.showHow) {
    for (const b of buttonsFor(ui).filter((v) => v.id === 'closehow')) drawButton(ctx, b, ui);
  }
}
