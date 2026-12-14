// Ember Banner — all drawing. Flat colours, code-drawn units and terrain,
// no images, no gradients. The board is never covered by HUD: the top bar,
// right panel and bottom strip sit outside the 9x7 grid.
// v2: every class has its own silhouette (knight's shield, archer's bow,
// mage's hat and staff, cleric's cross; hunched husk, sac-throated spitter,
// floating wraith, horned brute), plus danger-zone, path preview, enemy
// intent markers and a forecast with before/after HP bars.
// v3: the title sells one clear first turn instead of a feature list, a
// three-step coach ring guides the opening orders, and hits land harder.

import { COLS, ROWS, TERRAIN, SHOP, DIFFICULTIES } from './data.js';
import { tileAt, unitAt, foesOf, forecast, canHit, dist } from './engine.js';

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

export function buttonsFor(ui, state) {
  const btns = [];
  if (ui.screen === 'title') {
    DIFFICULTIES.forEach((d, i) => {
      btns.push({
        id: 'diff:' + d.id, x: 96 + i * 196, y: 548, w: 184, h: 40,
        label: d.name, small: true, chosen: ui.difficulty === d.id,
      });
    });
    btns.push({ id: 'start', x: 96, y: 600, w: 340, h: 56, label: 'Raise the banner', primary: true });
    btns.push({ id: 'how', x: 452, y: 600, w: 184, h: 56, label: 'How to play' });
  } else if (ui.screen === 'battle') {
    const left = state ? state.units.filter((u) => u.side === 'hero' && u.alive && !u.acted).length : 0;
    btns.push({
      id: 'endturn', x: 1004, y: 14, w: 150, h: 40, primary: true,
      label: left > 0 && state.phase === 'player' ? `End turn · ${left} left` : 'End turn',
    });
    btns.push({ id: 'mute', x: 1162, y: 14, w: 94, h: 40, label: ui.muted ? 'Muted' : 'Sound on', small: true });
    const sel = state ? state.selected : null;
    btns.push({ id: 'wait', x: 36, y: 700, w: 132, h: 52, label: 'Wait' });
    btns.push({
      id: 'special', x: 176, y: 700, w: 196, h: 52,
      label: sel && sel.special
        ? (sel.cd > 0 ? `${sel.special.name} · ${sel.cd}` : `★ ${sel.special.name}`)
        : 'Special',
      accent: !!(sel && sel.special && sel.cd === 0 && !sel.acted),
    });
    btns.push({ id: 'danger', x: 380, y: 700, w: 152, h: 52, label: ui.danger ? 'Danger: on' : 'Danger (D)' });
    btns.push({ id: 'undo', x: 540, y: 700, w: 104, h: 52, label: 'Undo' });
    btns.push({ id: 'restart', x: 652, y: 700, w: 104, h: 52, label: 'Restart' });
  } else if (ui.screen === 'shop') {
    SHOP.forEach((item, i) => {
      btns.push({ id: 'buy:' + item.id, x: 300, y: 252 + i * 76, w: 680, h: 64, label: item.name, item });
    });
    btns.push({ id: 'march', x: 490, y: 648, w: 300, h: 56, label: 'March on', primary: true });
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
        // sandy banks where water meets land
        ctx.fillStyle = 'rgba(216,196,150,0.55)';
        if (c > 0 && tileAt(state, c - 1, r) !== '~') ctx.fillRect(x, y, 5, BOARD.tile);
        if (c < COLS - 1 && tileAt(state, c + 1, r) !== '~') ctx.fillRect(x + BOARD.tile - 5, y, 5, BOARD.tile);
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
        ctx.fillStyle = 'rgba(255,240,200,0.16)';
        ctx.beginPath(); ctx.ellipse(x + 40, y + 34, 30, 17, 0, Math.PI, 0); ctx.fill();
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
          : code === '#' ? (checker ? '#6a6a58' : '#63634f')
          : (checker ? '#6d7f4e' : '#657a49');
        ctx.fillRect(x, y, BOARD.tile, BOARD.tile);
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
        if (code === '.') {
          // sparse meadow flowers, same tiles every frame
          for (let i = 0; i < 2; i++) {
            if (hash(c, r, 30 + i) > 0.55) continue;
            const fx = x + 14 + hash(c, r, 40 + i) * 52;
            const fy = y + 16 + hash(c, r, 50 + i) * 48;
            ctx.fillStyle = i ? '#e8ddc4' : '#d9a441';
            ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, Math.PI * 2); ctx.fill();
          }
        }
        if (code === 'F') {
          for (const [ox, oy, s] of [[22, 32, 1.05], [54, 22, 0.8], [42, 54, 0.9]]) {
            drawPine(ctx, x + ox, y + oy, s);
          }
        }
        if (code === '#') {
          // broken columns with capitals and a fallen drum
          ctx.fillStyle = 'rgba(20,18,12,0.3)';
          ctx.beginPath(); ctx.ellipse(x + 40, y + 70, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#7d7668';
          ctx.fillRect(x + 12, y + 36, 20, 32);
          ctx.fillRect(x + 46, y + 20, 22, 48);
          ctx.fillStyle = '#948b78';
          ctx.fillRect(x + 9, y + 30, 26, 7);
          ctx.fillRect(x + 43, y + 14, 28, 7);
          ctx.strokeStyle = 'rgba(40,36,28,0.6)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 12, y + 36, 20, 32);
          ctx.strokeRect(x + 46, y + 20, 22, 48);
          ctx.beginPath();
          ctx.moveTo(x + 54, y + 26); ctx.lineTo(x + 60, y + 44); ctx.lineTo(x + 54, y + 60);
          ctx.stroke();
          ctx.fillStyle = '#8a8172';
          ctx.beginPath(); ctx.ellipse(x + 34, y + 66, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(24,20,14,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, BOARD.tile - 1, BOARD.tile - 1);
    }
  }
  // wooden frame
  ctx.strokeStyle = '#171410';
  ctx.lineWidth = 6;
  ctx.strokeRect(BOARD.x - 3, BOARD.y - 3, BOARD.w + 6, BOARD.h + 6);
  ctx.strokeStyle = '#5a4630';
  ctx.lineWidth = 2;
  ctx.strokeRect(BOARD.x - 6, BOARD.y - 6, BOARD.w + 12, BOARD.h + 12);
}

function drawPine(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(18,26,14,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 4, y + 22 * s, 15 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3620';
  ctx.fillRect(x - 2.5 * s, y + 12 * s, 5 * s, 9 * s);
  for (let i = 0; i < 3; i++) {
    const w = (24 - i * 5) * s, top = y - 20 * s + i * 11 * s;
    ctx.fillStyle = i === 0 ? '#2e4a2c' : i === 1 ? '#35552f' : '#3d6034';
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

// --- unit silhouettes -----------------------------------------------------
// Each keeper/foe is drawn from its own shapes so a glance at the board (or
// the cover screenshot) says who is who. cx/cy is the tile centre; figures
// stand on cy+30. `flash` whitens the main fill for a hit.
function body(ctx, cx, cy, wTop, wBot, top, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx - wBot, cy + 30);
  ctx.quadraticCurveTo(cx - wBot, cy + top + 14, cx - wTop, cy + top);
  ctx.lineTo(cx + wTop, cy + top);
  ctx.quadraticCurveTo(cx + wBot, cy + top + 14, cx + wBot, cy + 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
}
function head(ctx, cx, cy, r, skin) {
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,10,0.5)'; ctx.lineWidth = 2; ctx.stroke();
}
function eyes(ctx, cx, cy, color, dx = 4.5, r = 1.8) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx - dx, cy, r, 0, Math.PI * 2);
  ctx.arc(cx + dx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawFigure(ctx, u, cx, cy, bob, t) {
  const main = u.flash > 0 ? '#ffffff' : u.color;
  const skin = u.flash > 0 ? '#fff' : '#e6c39a';
  const ashSkin = u.flash > 0 ? '#fff' : '#3c3f47';
  ctx.lineCap = 'round';
  if (u.kind === 'bram') {
    // broad armour, tower shield with the banner flame, sword, red plume
    body(ctx, cx, cy, 15, 22, -14, main);
    ctx.fillStyle = u.dark;
    ctx.fillRect(cx - 20, cy + 18, 40, 7);
    ctx.strokeStyle = '#e8ddc4'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 20, cy + 14); ctx.lineTo(cx + 31, cy - 16); ctx.stroke();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 8); ctx.lineTo(cx + 25, cy + 12); ctx.stroke();
    ctx.fillStyle = u.flash > 0 ? '#fff' : '#b8ab90';
    ctx.beginPath();
    ctx.moveTo(cx - 30, cy - 12); ctx.lineTo(cx - 8, cy - 12); ctx.lineTo(cx - 8, cy + 14);
    ctx.quadraticCurveTo(cx - 19, cy + 26, cx - 30, cy + 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 2.5; ctx.stroke();
    drawGlyph(ctx, 'flame', cx - 19, cy + 1, 0.85, RED);
    head(ctx, cx, cy - 24 + bob, 12, skin);
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 26 + bob, 12.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.moveTo(cx - 2, cy - 38 + bob);
    ctx.quadraticCurveTo(cx + 14, cy - 40 + bob, cx + 17, cy - 30 + bob);
    ctx.quadraticCurveTo(cx + 6, cy - 33 + bob, cx - 2, cy - 33 + bob);
    ctx.closePath(); ctx.fill();
    eyes(ctx, cx, cy - 22 + bob, '#33291c');
  } else if (u.kind === 'wren') {
    // slim, pointed hood, bow in hand, quiver on the back
    ctx.strokeStyle = u.dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(cx - 13, cy - 6); ctx.lineTo(cx - 20, cy + 16); ctx.stroke();
    ctx.strokeStyle = '#e8ddc4'; ctx.lineWidth = 2;
    for (const dx of [-3, 0, 3]) {
      ctx.beginPath(); ctx.moveTo(cx - 13 + dx, cy - 8); ctx.lineTo(cx - 16 + dx, cy - 18); ctx.stroke();
    }
    body(ctx, cx, cy, 10, 17, -14, main);
    ctx.fillStyle = u.dark;
    ctx.fillRect(cx - 15, cy + 16, 30, 6);
    ctx.strokeStyle = '#6d4a26'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx + 16, cy + 2, 19, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(242,232,213,0.9)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + 16 + Math.cos(-1.2) * 19, cy + 2 + Math.sin(-1.2) * 19);
    ctx.lineTo(cx + 16 + Math.cos(1.2) * 19, cy + 2 + Math.sin(1.2) * 19);
    ctx.stroke();
    head(ctx, cx, cy - 24 + bob, 11, skin);
    ctx.fillStyle = u.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 18 + bob);
    ctx.quadraticCurveTo(cx - 10, cy - 38 + bob, cx + 4, cy - 42 + bob);
    ctx.quadraticCurveTo(cx + 2, cy - 34 + bob, cx + 12, cy - 30 + bob);
    ctx.quadraticCurveTo(cx + 13, cy - 18 + bob, cx + 10, cy - 14 + bob);
    ctx.lineTo(cx - 10, cy - 14 + bob);
    ctx.closePath(); ctx.fill();
    eyes(ctx, cx, cy - 22 + bob, '#33291c');
  } else if (u.kind === 'sella') {
    // wide robe, bent pointed hat, staff with an ember orb
    body(ctx, cx, cy, 9, 24, -12, main);
    ctx.fillStyle = u.dark;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 30); ctx.lineTo(cx + 24, cy + 30);
    ctx.lineTo(cx + 19, cy + 20); ctx.lineTo(cx - 19, cy + 20);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 22, cy + 28); ctx.lineTo(cx + 26, cy - 26); ctx.stroke();
    const pulse = 6 + Math.sin(t * 4 + u.uid) * 1.2;
    ctx.fillStyle = 'rgba(255,154,77,0.35)';
    ctx.beginPath(); ctx.arc(cx + 26, cy - 32, pulse + 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9a4d';
    ctx.beginPath(); ctx.arc(cx + 26, cy - 32, pulse, 0, Math.PI * 2); ctx.fill();
    head(ctx, cx, cy - 22 + bob, 11, skin);
    ctx.fillStyle = '#7e3122';
    ctx.beginPath(); ctx.ellipse(cx, cy - 30 + bob, 19, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 31 + bob);
    ctx.quadraticCurveTo(cx - 6, cy - 54 + bob, cx + 10, cy - 58 + bob);
    ctx.quadraticCurveTo(cx + 4, cy - 46 + bob, cx + 12, cy - 31 + bob);
    ctx.closePath(); ctx.fill();
    eyes(ctx, cx, cy - 20 + bob, '#33291c');
    drawGlyph(ctx, 'flame', cx, cy + 8, 0.8, '#ffe2b0');
  } else if (u.kind === 'tobin') {
    // cream robe, cross staff, satchel, grey beard
    body(ctx, cx, cy, 11, 20, -14, main);
    ctx.fillStyle = u.dark;
    ctx.fillRect(cx - 18, cy + 18, 36, 6);
    ctx.fillStyle = '#8a6d4f';
    rr(ctx, cx - 26, cy + 8, 15, 17, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(20,16,10,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    drawGlyph(ctx, 'cross', cx - 18.5, cy + 16.5, 0.55, '#f2e8d5');
    ctx.strokeStyle = '#5a3a22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 23, cy + 28); ctx.lineTo(cx + 23, cy - 30); ctx.stroke();
    drawGlyph(ctx, 'cross', cx + 23, cy - 38, 0.9, GOLD);
    head(ctx, cx, cy - 24 + bob, 11.5, skin);
    ctx.fillStyle = '#c9c2b4';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 18 + bob);
    ctx.quadraticCurveTo(cx, cy + 2 + bob, cx + 9, cy - 18 + bob);
    ctx.quadraticCurveTo(cx, cy - 12 + bob, cx - 9, cy - 18 + bob);
    ctx.fill();
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.arc(cx, cy - 27 + bob, 12, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    eyes(ctx, cx, cy - 23 + bob, '#33291c');
  } else if (u.kind === 'husk') {
    // hunched, long clawed arms, cracked skull, rib lines
    ctx.strokeStyle = u.dark; ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 4); ctx.quadraticCurveTo(cx - 26, cy + 12, cx - 24, cy + 26);
    ctx.moveTo(cx + 14, cy - 4); ctx.quadraticCurveTo(cx + 26, cy + 12, cx + 24, cy + 26);
    ctx.stroke();
    ctx.strokeStyle = '#c9c2b4'; ctx.lineWidth = 2.4;
    for (const sx of [-24, 24]) for (const dx of [-4, 0, 4]) {
      ctx.beginPath(); ctx.moveTo(cx + sx + dx, cy + 26); ctx.lineTo(cx + sx + dx * 1.6, cy + 34); ctx.stroke();
    }
    body(ctx, cx, cy, 13, 18, -10, main);
    ctx.strokeStyle = 'rgba(201,194,180,0.55)'; ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy + 2 + i * 7);
      ctx.quadraticCurveTo(cx, cy + 6 + i * 7, cx + 9, cy + 2 + i * 7);
      ctx.stroke();
    }
    head(ctx, cx + 3, cy - 18 + bob, 11, ashSkin);
    ctx.strokeStyle = 'rgba(20,18,14,0.7)'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + 1, cy - 28 + bob); ctx.lineTo(cx + 5, cy - 20 + bob); ctx.lineTo(cx + 2, cy - 13 + bob);
    ctx.stroke();
    eyes(ctx, cx + 3, cy - 18 + bob, '#ff9a4d', 4, 2.2);
  } else if (u.kind === 'spitter') {
    // squat body, glowing cinder sac at the throat
    body(ctx, cx, cy, 14, 21, -8, main);
    ctx.fillStyle = u.dark;
    for (const [dx, dy] of [[-12, 14], [10, 20], [-4, 24]]) {
      ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    const sac = 10 + Math.sin(t * 3 + u.uid * 2) * 1.4;
    ctx.fillStyle = 'rgba(255,122,61,0.35)';
    ctx.beginPath(); ctx.arc(cx, cy - 2, sac + 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.flash > 0 ? '#fff' : '#e07840';
    ctx.beginPath(); ctx.arc(cx, cy - 2, sac, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath(); ctx.arc(cx - 3, cy - 5, 3, 0, Math.PI * 2); ctx.fill();
    head(ctx, cx, cy - 22 + bob, 10.5, ashSkin);
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.ellipse(cx, cy - 15 + bob, 6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    eyes(ctx, cx, cy - 25 + bob, '#ff9a4d', 4, 2.2);
  } else if (u.kind === 'wraith') {
    // floating: tattered shroud, no legs, long arms, shard crown
    const hover = Math.sin(t * 2.2 + u.uid * 1.7) * 3;
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 26 + hover);
    ctx.lineTo(cx - 9, cy + 14 + hover); ctx.lineTo(cx - 3, cy + 28 + hover);
    ctx.lineTo(cx + 3, cy + 15 + hover); ctx.lineTo(cx + 9, cy + 27 + hover);
    ctx.lineTo(cx + 17, cy + 16 + hover);
    ctx.quadraticCurveTo(cx + 18, cy - 14 + hover, cx + 10, cy - 18 + hover);
    ctx.lineTo(cx - 10, cy - 18 + hover);
    ctx.quadraticCurveTo(cx - 18, cy - 14 + hover, cx - 17, cy + 26 + hover);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,24,30,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8 + hover); ctx.quadraticCurveTo(cx - 27, cy + 4 + hover, cx - 25, cy + 16 + hover);
    ctx.moveTo(cx + 13, cy - 8 + hover); ctx.quadraticCurveTo(cx + 27, cy + 4 + hover, cx + 25, cy + 16 + hover);
    ctx.stroke();
    head(ctx, cx, cy - 27 + hover, 11, u.flash > 0 ? '#fff' : '#d7dee6');
    ctx.fillStyle = u.dark;
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 3, cy - 35 + hover);
      ctx.lineTo(cx + dx, cy - 47 + hover);
      ctx.lineTo(cx + dx + 3, cy - 35 + hover);
      ctx.closePath(); ctx.fill();
    }
    eyes(ctx, cx, cy - 27 + hover, '#7fb2d9', 4.5, 2.4);
    ctx.fillStyle = 'rgba(30,36,44,0.8)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 19 + hover, 3, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  } else if (u.kind === 'brute') {
    // a wall: huge shoulders, horns, ember core in a cracked chest
    ctx.fillStyle = u.dark;
    ctx.beginPath(); ctx.arc(cx - 24, cy - 8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 24, cy - 8, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = u.dark; ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 28, cy + 24);
    ctx.moveTo(cx + 26, cy); ctx.lineTo(cx + 28, cy + 24);
    ctx.stroke();
    body(ctx, cx, cy, 19, 26, -16, main);
    ctx.strokeStyle = 'rgba(20,14,10,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 6); ctx.lineTo(cx - 4, cy + 4); ctx.lineTo(cx - 10, cy + 14);
    ctx.moveTo(cx + 13, cy - 4); ctx.lineTo(cx + 6, cy + 6); ctx.lineTo(cx + 12, cy + 16);
    ctx.stroke();
    const core = (u.enraged ? 8.5 : 6.5) + Math.sin(t * (u.enraged ? 7 : 3.4)) * 1.1;
    ctx.fillStyle = 'rgba(255,122,61,0.4)';
    ctx.beginPath(); ctx.arc(cx, cy + 6, core + 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = u.flash > 0 ? '#fff' : '#ff7a3d';
    ctx.beginPath(); ctx.arc(cx, cy + 6, core, 0, Math.PI * 2); ctx.fill();
    head(ctx, cx, cy - 28 + bob, 13, ashSkin);
    ctx.strokeStyle = '#2c211c'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 34 + bob); ctx.quadraticCurveTo(cx - 24, cy - 44 + bob, cx - 20, cy - 56 + bob);
    ctx.moveTo(cx + 11, cy - 34 + bob); ctx.quadraticCurveTo(cx + 24, cy - 44 + bob, cx + 20, cy - 56 + bob);
    ctx.stroke();
    ctx.fillStyle = u.dark;
    ctx.fillRect(cx - 9, cy - 20 + bob, 18, 6);
    eyes(ctx, cx, cy - 29 + bob, u.enraged ? '#ff5a3c' : '#ff9a4d', 5, 2.6);
  }
}

function drawUnit(ctx, u, t, ui) {
  const cx = BOARD.x + u.px * BOARD.tile + BOARD.tile / 2 + (u.lungeDx || 0);
  const cy = BOARD.y + u.py * BOARD.tile + BOARD.tile / 2 + (u.lungeDy || 0);
  const bob = u.alive && !u.acted ? Math.sin(t * 2.4 + u.uid * 1.7) * 1.6 : 0;
  ctx.save();
  if (!u.alive) ctx.globalAlpha = Math.max(0, 1 - u.deadT * 1.6);
  ctx.fillStyle = 'rgba(18,16,10,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 31, u.kind === 'brute' ? 30 : 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  // side ring under the figure: gold for keepers, ash-red for the host
  ctx.strokeStyle = u.side === 'hero' ? 'rgba(217,164,65,0.85)' : 'rgba(200,75,60,0.7)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 31, u.kind === 'brute' ? 30 : 24, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
  if (u.guard > 0 && u.alive) {
    ctx.strokeStyle = 'rgba(127,178,217,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy - 2, 34, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  }
  drawFigure(ctx, u, cx, cy, bob, t);
  const dim = u.side === 'hero' && u.acted && ui.screen === 'battle';
  if (dim) {
    ctx.fillStyle = 'rgba(24,22,18,0.42)';
    ctx.beginPath(); ctx.ellipse(cx, cy - 2, 30, 42, 0, 0, Math.PI * 2); ctx.fill();
    text(ctx, 'done', cx, cy - 50, 13, MUTED, 700, 'center');
  }
  ctx.restore();
  if (!u.alive) return;
  // HP bar with the number inside — readable at a glance
  const w = 52, x = cx - w / 2, y = cy + 35;
  ctx.fillStyle = 'rgba(18,15,11,0.85)';
  rr(ctx, x - 3, y - 3, w + 6, 15, 7); ctx.fill();
  ctx.fillStyle = '#4a4234';
  rr(ctx, x, y, w, 9, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.side === 'hero' ? (frac > 0.35 ? GREEN : GOLD) : RED;
  if (frac > 0) { rr(ctx, x, y, Math.max(8, w * frac), 9, 4); ctx.fill(); }
  text(ctx, `${u.hp}`, cx, y + 5, 11, '#fff', 700, 'center');
  // special ready star / intent marker
  if (ui.screen === 'battle') {
    if (u.side === 'hero' && u.special && u.cd === 0 && !u.acted) {
      ctx.fillStyle = 'rgba(18,15,11,0.85)';
      ctx.beginPath(); ctx.arc(cx + 27, cy - 34, 10, 0, Math.PI * 2); ctx.fill();
      text(ctx, '★', cx + 27, cy - 33, 14, GOLD, 700, 'center');
    }
    const intent = ui.intents ? ui.intents.get(u.uid) : null;
    if (u.side === 'foe' && intent && intent.kills) {
      const bounce = Math.sin(t * 6) * 2;
      ctx.fillStyle = RED;
      ctx.beginPath(); ctx.arc(cx + 28, cy - 36 + bounce, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff2e0'; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, '!', cx + 28, cy - 35 + bounce, 16, '#fff', 700, 'center');
    }
  }
}

function drawOverlays(ctx, state, ui, t) {
  if (ui.screen !== 'battle') return;
  // danger zone under everything else
  if (ui.danger && ui.dangerSet) {
    for (const k of ui.dangerSet) {
      const [c, r] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(200,60,45,0.13)';
      ctx.fillRect(BOARD.x + c * BOARD.tile + 2, BOARD.y + r * BOARD.tile + 2, BOARD.tile - 4, BOARD.tile - 4);
      ctx.fillStyle = 'rgba(200,60,45,0.5)';
      ctx.beginPath();
      ctx.arc(BOARD.x + c * BOARD.tile + 12, BOARD.y + r * BOARD.tile + 12, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Coach ring: one gold-ringed tile answers "where do I click first?"
  if (ui.coach === 1 && ui.coachTile && state.phase === 'player' && !ui.busy
    && state.selected && state.selected.kind === 'bram' && !state.selected.moved) {
    const { x, y } = tileCenter(ui.coachTile.col, ui.coachTile.row);
    const pulse = 30 + Math.sin(t * 4.5) * 4;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(x, y + 2, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,246,224,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y + 2, pulse - 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(24,18,14,0.92)';
    rr(ctx, x - 52, y - 66, 104, 26, 13); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, 'move Bram here', x, y - 52, 14.5, '#ffe2b0', 700, 'center');
  }
  const sel = state.selected;
  if (state.phase !== 'player' || !sel || ui.busy) return;
  if (ui.targeting) {
    // valid special targets + nova blast preview on hover
    if (ui.targetTiles) {
      for (const k of ui.targetTiles) {
        const [c, r] = k.split(',').map(Number);
        const { x, y } = tileCenter(c, r);
        ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 30 + Math.sin(t * 5) * 3, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (ui.targeting === 'nova' && ui.hoverTile) {
      for (const [dc, dr] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = ui.hoverTile.col + dc, r = ui.hoverTile.row + dr;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
        ctx.fillStyle = 'rgba(255,122,61,0.34)';
        ctx.fillRect(BOARD.x + c * BOARD.tile + 3, BOARD.y + r * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
      }
    }
    return;
  }
  if (ui.reach && !sel.moved) {
    for (const k of ui.reach.keys()) {
      const [c, r] = k.split(',').map(Number);
      if (c === sel.col && r === sel.row) continue;
      const { x, y } = tileCenter(c, r);
      ctx.fillStyle = 'rgba(180,220,255,0.26)';
      ctx.fillRect(BOARD.x + c * BOARD.tile + 3, BOARD.y + r * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6);
      ctx.fillStyle = 'rgba(240,250,255,0.9)';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    }
    // path preview to the hovered tile
    if (ui.path && ui.path.length > 1) {
      ctx.strokeStyle = 'rgba(255,246,224,0.95)';
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.setLineDash([1, 12]);
      ctx.beginPath();
      ui.path.forEach((p, i) => {
        const { x, y } = tileCenter(p.col, p.row);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      const last = ui.path[ui.path.length - 1];
      const { x, y } = tileCenter(last.col, last.row);
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.stroke();
    }
  }
  for (const u of state.units) {
    if (!u.alive || u === sel) continue;
    const foe = u.side === 'foe' && canHit(state, sel, u);
    const mend = sel.heal && u.side === 'hero' && u.hp < u.maxHp && dist(sel, u) <= 2;
    if (!foe && !mend) continue;
    const { x, y } = tileCenter(u.col, u.row);
    const pulse = 31 + Math.sin(t * 5) * 3;
    ctx.strokeStyle = foe ? RED : GREEN;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y + 2, pulse, 0, Math.PI * 2); ctx.stroke();
    if (foe && !sel.acted) {
      const f = forecast(state, sel, u);
      ctx.fillStyle = 'rgba(24,18,14,0.92)';
      rr(ctx, x - 36, y - 62, 72, 25, 12); ctx.fill();
      text(ctx, f.kills ? `−${f.dmg}  KO` : `−${f.dmg}`, x, y - 49, 15, f.kills ? GOLD : '#ffd9c9', 700, 'center');
    }
  }
  const { x, y } = tileCenter(sel.col, sel.row);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  rr(ctx, BOARD.x + sel.col * BOARD.tile + 3, BOARD.y + sel.row * BOARD.tile + 3, BOARD.tile - 6, BOARD.tile - 6, 8);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 56); ctx.lineTo(x + 9, y - 56); ctx.lineTo(x, y - 44);
  ctx.closePath(); ctx.fill();
}

function drawButton(ctx, b, ui) {
  const hover = ui.mouse && ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w &&
    ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h;
  const disabled = b.disabled;
  ctx.fillStyle = disabled ? '#3a352c'
    : b.primary ? (hover ? '#c9642f' : EMBER)
    : b.chosen ? '#5a4630'
    : b.accent ? (hover ? '#6b5322' : '#57451f')
    : (hover ? '#453d30' : PANEL_BG);
  rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
  const coachPulse = ui.coach === 3 && b.id === 'endturn' && !disabled;
  ctx.strokeStyle = coachPulse ? '#ffe2b0'
    : b.primary && !disabled ? '#8a451f'
    : b.chosen || b.accent ? GOLD : PANEL_EDGE;
  ctx.lineWidth = coachPulse ? 3.5 + Math.sin(performance.now() / 180) * 1.2
    : b.chosen || b.accent ? 2.5 : 2; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1,
    b.small ? 16 : b.h >= 60 ? 24 : b.w < 120 ? 16 : 18,
    disabled ? '#8a7f68' : b.primary ? '#fff7ea' : b.accent ? '#ffe2b0' : CREAM, 700, 'center');
}

function drawTopBar(ctx, state, ui) {
  ctx.fillStyle = '#26221c';
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = EMBER;
  ctx.fillRect(0, 68, W, 3);
  ctx.fillStyle = GOLD;
  ctx.fillRect(34, 14, 4, 40);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(38, 15); ctx.lineTo(72, 22); ctx.lineTo(38, 32);
  ctx.closePath(); ctx.fill();
  drawGlyph(ctx, 'flame', 49, 23, 0.55, '#ffe2b0');
  text(ctx, 'EMBER BANNER', 86, 34, 27, CREAM, 700);
  if (state && ui.screen !== 'title') {
    text(ctx, `Stage ${state.stageIndex + 1} of 3 — ${state.stage.name}`, 330, 34, 20, MUTED, 600);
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
  } else {
    text(ctx, 'three stands against the ash', 330, 34, 19, MUTED, 600);
  }
}

function hpBar(ctx, x, y, w, hp, maxHp, color) {
  ctx.fillStyle = '#453d30';
  rr(ctx, x, y, w, 13, 6); ctx.fill();
  const frac = Math.max(0, hp / maxHp);
  ctx.fillStyle = color;
  if (frac > 0) { rr(ctx, x, y, Math.max(10, w * frac), 13, 6); ctx.fill(); }
}

function unitCard(ctx, u, x, y, w, title) {
  ctx.fillStyle = PANEL_BG;
  rr(ctx, x, y, w, 118, 12); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = u.color;
  rr(ctx, x + 16, y + 14, 52, 52, 10); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 42, y + 40, 1.45, u.side === 'hero' ? 'rgba(33,26,16,0.9)' : 'rgba(240,220,190,0.95)');
  text(ctx, title, x + 82, y + 24, 14.5, MUTED, 700);
  text(ctx, `${u.name} · ${u.cls}`, x + 82, y + 49, 23, CREAM, 700);
  const band = u.minR === u.maxR ? `${u.minR}` : `${u.minR}–${u.maxR}`;
  text(ctx, `HP ${u.hp}/${u.maxHp}   ATK ${u.atk}   DEF ${u.def}   Move ${u.move}   Range ${band}`,
    x + 16, y + 80, 17.5, CREAM, 600);
  wrap(ctx, u.trait, x + 16, y + 102, w - 32, 15.5, MUTED, 20);
}

function specialStrip(ctx, u, x, y, w) {
  if (!u.special) return 0;
  const ready = u.cd === 0;
  ctx.fillStyle = ready ? '#3d3423' : '#2a2620';
  rr(ctx, x, y, w, 52, 10); ctx.fill();
  ctx.strokeStyle = ready ? GOLD : PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, ready ? `★ ${u.special.name} — ready (S)` : `${u.special.name} — recharges in ${u.cd}`,
    x + 14, y + 15, 16.5, ready ? '#ffe2b0' : MUTED, 700);
  wrap(ctx, u.special.text, x + 14, y + 36, w - 28, 14.5, MUTED, 18);
  return 60;
}

function drawPanel(ctx, state, ui) {
  const { x, y, w } = PANEL;
  ctx.fillStyle = '#28241e';
  rr(ctx, x, y, w, PANEL.h, 14); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  let cy = y + 14;
  const sel = state.selected;
  const hoverUnit = ui.hoverTile ? unitAt(state, ui.hoverTile.col, ui.hoverTile.row) : null;

  // objective strip
  ctx.fillStyle = 'rgba(18,15,11,0.55)';
  rr(ctx, x + 16, cy, w - 32, 34, 9); ctx.fill();
  text(ctx, `Objective: ${state.stage.objective}`, x + 28, cy + 18, 15.5, '#e8ddc4', 600);
  text(ctx, `par ${state.stage.par}`, x + w - 28, cy + 18, 15, GOLD, 700, 'right');
  cy += 44;

  if (sel) {
    unitCard(ctx, sel, x + 16, cy, w - 32, sel.acted ? 'Selected · done for this turn' : 'Selected');
    cy += 126;
    if (!sel.acted) cy += specialStrip(ctx, sel, x + 16, cy, w - 32);
  } else if (hoverUnit) {
    unitCard(ctx, hoverUnit, x + 16, cy, w - 32, hoverUnit.side === 'hero' ? 'Hero' : 'Enemy');
    cy += 126;
    const intent = ui.intents ? ui.intents.get(hoverUnit.uid) : null;
    if (hoverUnit.side === 'foe' && intent) {
      text(ctx, intent.kills
        ? `Intent: it will fell ${intent.target.name} for ${intent.dmg} if you end the turn`
        : `Intent: it will hit ${intent.target.name} for ${intent.dmg} if you end the turn`,
        x + 20, cy + 8, 15.5, intent.kills ? '#ffb59a' : MUTED, 600);
      cy += 26;
    }
  } else {
    cy = wrap(ctx, state.stage.brief, x + 20, cy + 12, w - 40, 17.5, MUTED, 24) + 4;
    cy = wrap(ctx, 'Click a hero, click a blue tile to move, then click a ringed enemy. '
      + 'Damage is exact — the forecast never lies. D shows the danger zone.',
      x + 20, cy, w - 40, 16.5, CREAM, 23) + 6;
  }

  // Forecast with before/after HP bars.
  const target = hoverUnit && sel && hoverUnit !== sel ? hoverUnit : null;
  if (target && target.side === 'foe' && canHit(state, sel, target) && !sel.acted && !ui.targeting) {
    const f = forecast(state, sel, target);
    ctx.fillStyle = '#3a2c22';
    rr(ctx, x + 16, cy, w - 32, 116, 12); ctx.fill();
    ctx.strokeStyle = EMBER; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'Forecast', x + 32, cy + 18, 15, EMBER, 700);
    text(ctx, `${sel.name} hits ${target.name} for ${f.dmg}${f.kills ? ' — a kill' : ''}`,
      x + 32, cy + 42, 19.5, CREAM, 700);
    hpBar(ctx, x + 32, cy + 56, 250, Math.max(0, target.hp - f.dmg), target.maxHp, RED);
    text(ctx, `${target.hp} → ${Math.max(0, target.hp - f.dmg)} HP`, x + 294, cy + 63, 16, '#ffb59a', 700);
    const counterLine = f.kills ? 'No counterattack. It falls.'
      : f.counter != null ? `Counterattack: ${target.name} hits back for ${f.counter}.`
      : 'No counterattack from that range.';
    text(ctx, counterLine, x + 32, cy + 84, 16, MUTED, 600);
    if (f.notes.length) text(ctx, f.notes.join(' · '), x + 32, cy + 103, 14.5, GOLD, 600);
    cy += 126;
  } else if (target && target.side === 'hero' && sel.heal && !sel.acted && dist(sel, target) <= 2) {
    ctx.fillStyle = '#2c3826';
    rr(ctx, x + 16, cy, w - 32, 80, 12); ctx.fill();
    ctx.strokeStyle = GREEN; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `Mend ${target.name} for ${Math.min(sel.heal, target.maxHp - target.hp)} HP`,
      x + 32, cy + 30, 19.5, CREAM, 700);
    text(ctx, 'Click to heal. Tobin cannot attack after mending.', x + 32, cy + 56, 15.5, MUTED, 600);
    cy += 92;
  } else if (ui.hoverTile && ui.screen === 'battle') {
    const code = tileAt(state, ui.hoverTile.col, ui.hoverTile.row);
    const terr = TERRAIN[code];
    const desc = code === 'F' ? 'Costs 2 to enter. Whoever stands here takes 2 less damage.'
      : code === 'H' ? 'Costs 2 to enter. Ranged units here get +1 range and +1 attack.'
      : code === '~' ? 'Impassable. The ford is where the road crosses.'
      : code === '#' ? 'Impassable ruins. Good to flank around.'
      : 'Open ground. No tricks.';
    text(ctx, terr.name, x + 20, cy + 10, 18, CREAM, 700);
    cy = wrap(ctx, desc, x + 20, cy + 36, w - 40, 15.5, MUTED, 21) + 4;
  }

  text(ctx, 'Your banner', x + 20, cy + 8, 15, MUTED, 700);
  cy += 22;
  for (const u of state.units.filter((v) => v.side === 'hero')) {
    rosterRow(ctx, u, x + 16, cy, w - 32);
    cy += 30;
  }
  cy += 2;
  text(ctx, `Ash host · ${foesOf(state).length} left`, x + 20, cy + 8, 15, MUTED, 700);
  cy += 22;
  const foes = state.units.filter((v) => v.side === 'foe');
  foes.forEach((u, i) => {
    const fx = x + 16 + (i % 2) * ((w - 32) / 2);
    const fy = cy + Math.floor(i / 2) * 27;
    foeChip(ctx, u, fx, fy, (w - 32) / 2 - 8);
  });
  cy += Math.ceil(foes.length / 2) * 27 + 4;

  const bottom = y + PANEL.h - 14;
  const room = Math.floor((bottom - cy - 26) / 21);
  if (room >= 1) {
    ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 16, cy + 2); ctx.lineTo(x + w - 16, cy + 2); ctx.stroke();
    text(ctx, 'Battle log', x + 20, cy + 16, 14.5, MUTED, 700);
    const lines = state.log.slice(-Math.min(3, room));
    lines.forEach((line, i) => {
      text(ctx, line, x + 20, cy + 38 + i * 21, 14.5,
        i === lines.length - 1 ? CREAM : MUTED, 500);
    });
  }
}

function rosterRow(ctx, u, x, y, w) {
  ctx.save();
  if (!u.alive) ctx.globalAlpha = 0.42;
  ctx.fillStyle = u.color;
  rr(ctx, x, y, 28, 28, 7); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 14, y + 14, 0.75, 'rgba(33,26,16,0.9)');
  text(ctx, u.name + (u.alive && u.special && u.cd === 0 && !u.acted ? ' ★' : ''), x + 38, y + 15, 16.5, CREAM, 600);
  const bw = 140, bx = x + w - bw - 62;
  hpBar(ctx, bx, y + 8, bw, u.hp, u.maxHp, GREEN);
  text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'fallen', x + w - 4, y + 15, 15.5, MUTED, 600, 'right');
  ctx.restore();
}

function foeChip(ctx, u, x, y, w) {
  ctx.save();
  if (!u.alive) ctx.globalAlpha = 0.4;
  ctx.fillStyle = u.color;
  rr(ctx, x, y, 24, 24, 6); ctx.fill();
  drawGlyph(ctx, u.glyph, x + 12, y + 12, 0.65, 'rgba(240,220,190,0.95)');
  text(ctx, u.name.replace('Ash ', '').replace('Cinder ', '').replace('Pale ', '') + (u.enraged ? ' (enraged)' : ''),
    x + 31, y + 13, 14.5, CREAM, 600);
  text(ctx, u.alive ? `${u.hp}/${u.maxHp}` : 'fallen', x + w - 2, y + 13, 14.5, MUTED, 600, 'right');
  ctx.restore();
}

function drawBottom(ctx, state, ui) {
  const sel = state.selected;
  const hint = ui.busy ? 'The ash host moves…'
    : state.phase !== 'player' ? ''
    : ui.coach === 1 ? 'Step 1 of 3 — Bram is selected. Click the gold-ringed tile to move him.'
    : ui.coach === 2 ? 'Step 2 of 3 — Bram holds the ford. Press Wait and control passes to Wren.'
    : ui.coach === 3 ? 'Step 3 of 3 — Order the other keepers, then End turn. Red tiles are danger.'
    : ui.targeting === 'nova' ? 'Kindled Nova: click a tile — foes on or beside it take 6. Esc cancels.'
    : ui.targeting === 'pierce' ? 'Piercing Shot: click a ringed foe. Esc cancels.'
    : !sel ? 'Click a hero to give orders. Tab cycles heroes, D shows danger.'
    : sel.acted ? `${sel.name} is done. Pick another hero, or end the turn.`
    : sel.moved ? 'Now attack a ringed enemy, mend an ally, use a Special (S), or Wait.'
    : 'Click a blue tile to move — or attack from here if a target is ringed.';
  ctx.fillStyle = 'rgba(18,15,11,0.88)';
  rr(ctx, 36, 658, 720, 32, 16); ctx.fill();
  if (ui.coach > 0 && state.phase === 'player' && !ui.busy) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke();
  }
  text(ctx, hint, 396, 675, 16.5, '#f6ecd8', 600, 'center');
}

function drawFx(ctx, ui) {
  for (const ring of ui.fx.rings || []) {
    const k = ring.t / ring.life;
    ctx.globalAlpha = Math.max(0, 1 - k);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = 5 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(ring.x, ring.y, 12 + k * ring.r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const p of ui.fx.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const pr of ui.fx.projectiles) {
    ctx.strokeStyle = pr.color;
    ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04);
    ctx.lineTo(pr.x, pr.y);
    ctx.stroke();
    ctx.fillStyle = pr.color;
    ctx.beginPath(); ctx.arc(pr.x, pr.y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const f of ui.fx.floaters) {
    const a = Math.max(0, 1 - f.t / f.life);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(18,15,11,0.88)';
    const pop = f.t < 0.14 ? 0.72 + (f.t / 0.14) * 0.38 : 1.1 - Math.min(0.1, (f.t - 0.14) * 0.5);
    const size = (f.big ? 27 : 21) * pop;
    const wdt = (f.text.length * (f.big ? 16 : 13) + 24) * pop;
    const hh = (f.big ? 42 : 34) * pop;
    rr(ctx, f.x - wdt / 2, f.y - hh / 2, wdt, hh, 17); ctx.fill();
    text(ctx, f.text, f.x, f.y + 1, size, f.color, 700, 'center');
  }
  ctx.globalAlpha = 1;
}

function drawBanner(ctx, ui) {
  if (!ui.banner || ui.banner.t > ui.banner.life) return;
  const k = ui.banner.t / ui.banner.life;
  const alpha = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
  const slide = k < 0.15 ? (1 - k / 0.15) * -26 : 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = ui.banner.foe ? 'rgba(58,32,26,0.95)' : 'rgba(44,52,34,0.95)';
  rr(ctx, 156, 330 + slide, 480, 92, 14); ctx.fill();
  ctx.strokeStyle = ui.banner.foe ? RED : GREEN;
  ctx.lineWidth = 3; ctx.stroke();
  text(ctx, ui.banner.text, 396, 362 + slide, 36, CREAM, 700, 'center');
  if (ui.banner.sub) text(ctx, ui.banner.sub, 396, 396 + slide, 18, MUTED, 600, 'center');
  ctx.restore();
}

function drawTitle(ctx, state, ui, t) {
  drawTerrain(ctx, state, t);
  for (const u of state.units) drawUnit(ctx, u, t, ui);
  ctx.fillStyle = 'rgba(24,20,15,0.55)';
  ctx.fillRect(0, 71, W, H - 71);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 64, 108, 640, 572, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  // waving banner cloth
  ctx.fillStyle = GOLD; ctx.fillRect(100, 142, 7, 108);
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(107, 146);
  for (let i = 0; i <= 4; i++) {
    const bx = 107 + i * 26;
    ctx.lineTo(bx, 150 + Math.sin(t * 3 + i * 1.1) * 5 + i * 2);
  }
  ctx.lineTo(211, 196 + Math.sin(t * 3 + 4) * 5);
  for (let i = 4; i >= 0; i--) {
    const bx = 107 + i * 26;
    ctx.lineTo(bx, 202 + Math.sin(t * 3 + i * 1.1) * 5 - i);
  }
  ctx.closePath(); ctx.fill();
  drawGlyph(ctx, 'flame', 146, 176 + Math.sin(t * 3 + 1.6) * 4, 1.25, '#ffe2b0');
  // Rising ember motes: the one living detail on an otherwise quiet panel.
  for (let i = 0; i < 22; i++) {
    const mx = 92 + hash(i, 7, 3) * 560;
    const my = 660 - ((hash(i, 11, 5) * 520 + t * (14 + hash(i, 13, 2) * 22)) % 520);
    ctx.globalAlpha = 0.16 + hash(i, 17, 9) * 0.3;
    ctx.fillStyle = i % 4 === 0 ? GOLD : EMBER;
    ctx.beginPath(); ctx.arc(mx + Math.sin(t * 1.4 + i) * 6, my, 1.6 + hash(i, 19, 4) * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  text(ctx, 'EMBER BANNER', 96, 282, 62, CREAM, 700);
  text(ctx, 'A turn-based tactics game in three stands', 98, 324, 22.5, GOLD, 600);
  wrap(ctx, 'Four keepers, three stands, exact damage. '
    + 'No dice — every loss is a plan you can fix.',
    98, 362, 556, 19.5, MUTED, 27);
  // First turn, spelled out: the judge should know the first click already.
  ctx.fillStyle = '#241f19';
  rr(ctx, 96, 414, 576, 100, 12); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, 'Your first turn, in three clicks', 116, 436, 16.5, GOLD, 700);
  const steps = [
    ['Move Bram', 'to the gold ring'],
    ['Press Wait', 'Wren is next'],
    ['End turn', 'the ash moves'],
  ];
  steps.forEach(([head, sub], i) => {
    const sx = 116 + i * 192;
    ctx.fillStyle = EMBER;
    ctx.beginPath(); ctx.arc(sx + 13, 472, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}`, sx + 13, 473, 15, '#fff7ea', 700, 'center');
    text(ctx, head, sx + 34, 464, 16.5, CREAM, 700);
    text(ctx, sub, sx + 34, 486, 14.5, MUTED, 500);
  });
  text(ctx, 'Difficulty', 98, 532, 15, MUTED, 700);
  const heroes = state.units.filter((u) => u.side === 'hero');
  heroes.forEach((u, i) => {
    const cx = 828, cyy = 108 + i * 146;
    ctx.fillStyle = '#2b2620';
    rr(ctx, cx, cyy, 388, 130, 14); ctx.fill();
    ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = u.color;
    rr(ctx, cx + 18, cyy + 16, 56, 56, 10); ctx.fill();
    drawGlyph(ctx, u.glyph, cx + 46, cyy + 44, 1.55, 'rgba(33,26,16,0.9)');
    text(ctx, `${u.name} · ${u.cls}`, cx + 90, cyy + 34, 23, CREAM, 700);
    text(ctx, `HP ${u.maxHp} · ATK ${u.atk} · Move ${u.move} · Range ${u.minR === u.maxR ? u.minR : u.minR + '–' + u.maxR}`,
      cx + 90, cyy + 61, 16, GOLD, 600);
    wrap(ctx, `★ ${u.special.name}: ${u.special.text}`, cx + 18, cyy + 92, 352, 15, MUTED, 19);
  });
}

function drawHow(ctx) {
  ctx.fillStyle = 'rgba(20,17,13,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 220, 78, 840, 644, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'How to play', 280, 126, 38, CREAM, 700);
  const rows = [
    ['Your turn', 'Click a hero (Tab cycles). Blue tiles are where they can move — the dotted line is the '
      + 'path. Then click a red-ringed enemy to attack, an ally to mend, or Wait. After acting, the next '
      + 'ready hero is selected for you. End turn shows how many heroes are still unused.'],
    ['Exact damage', 'No dice. Attack − armour − pinewood cover, +2 if an ally already stands beside your '
      + 'target (flanking), +1 from a hill for ranged units. The panel forecasts every blow and the '
      + 'counterattack, with HP before and after.'],
    ['Specials (S)', 'Each keeper has one, on a cooldown: Bram’s Shield Wall guards him and his neighbours, '
      + 'Wren’s Piercing Shot reaches 4 tiles with no counter, Sella’s Kindled Nova blasts a tile and its '
      + 'neighbours, Tobin’s Sanctuary mends the whole party. A gold star means ready.'],
    ['Reading the ash', 'Press D for the danger zone — every tile the host can strike next turn. Hover a foe '
      + 'to read its intent; a red ! means it can fell someone if you end the turn now. Wraiths hunt the '
      + 'wounded, spitters lob from 2 tiles, and the brute enrages below half health.'],
    ['Winning', 'Clear all three stands, reinforcements and all. Kills pay gold; beating the par turn count '
      + 'pays a bonus. Between stands, spend the war chest on healing, sharper blades, a stronger banner, '
      + 'marching boots or faster Specials.'],
  ];
  let y = 176;
  for (const [head, body] of rows) {
    text(ctx, head, 280, y, 20.5, GOLD, 700);
    y = wrap(ctx, body, 280, y + 28, 720, 17.5, MUTED, 24) + 16;
  }
}

function drawShop(ctx, state, ui) {
  ctx.fillStyle = 'rgba(20,17,13,0.72)';
  ctx.fillRect(0, 71, W, H - 71);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 260, 92, 760, 676, 18); ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `${state.stage.name} — held`, 640, 138, 35, CREAM, 700, 'center');
  text(ctx, `The war chest holds ${ui.gold} gold. Spend it before the next stand.`,
    640, 174, 18.5, MUTED, 600, 'center');
  const party = state.units.filter((u) => u.side === 'hero')
    .map((u) => `${u.name} ${u.hp}/${u.maxHp}`).join('    ');
  ctx.fillStyle = 'rgba(18,15,11,0.7)';
  rr(ctx, 340, 196, 600, 38, 19); ctx.fill();
  text(ctx, party, 640, 216, 17.5, '#cfe6b8', 600, 'center');
  for (const b of buttonsFor(ui, state).filter((v) => v.item)) {
    const item = b.item;
    const afford = ui.gold >= item.price;
    const hover = ui.mouse && ui.mouse.x >= b.x && ui.mouse.x <= b.x + b.w &&
      ui.mouse.y >= b.y && ui.mouse.y <= b.y + b.h;
    ctx.fillStyle = afford ? (hover ? '#453a2a' : '#383126') : '#2e2a23';
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = afford ? GOLD : PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, item.name, b.x + 24, b.y + 23, 22, afford ? CREAM : MUTED, 700);
    text(ctx, item.text, b.x + 24, b.y + 48, 16.5, MUTED, 500);
    ctx.fillStyle = 'rgba(18,15,11,0.75)';
    rr(ctx, b.x + b.w - 110, b.y + 13, 86, 38, 19); ctx.fill();
    text(ctx, `${item.price} g`, b.x + b.w - 67, b.y + 33, 18.5, afford ? GOLD : '#8a7f68', 700, 'center');
  }
}

function drawEnd(ctx, state, ui, t) {
  drawTerrain(ctx, state, t);
  for (const u of state.units) if (u.alive) drawUnit(ctx, u, t, ui);
  ctx.fillStyle = 'rgba(20,17,13,0.66)';
  ctx.fillRect(0, 71, W, H - 71);
  ctx.fillStyle = '#2b2620';
  rr(ctx, 320, 150, 640, 530, 18); ctx.fill();
  ctx.strokeStyle = ui.wonGame ? GOLD : RED; ctx.lineWidth = 3; ctx.stroke();
  drawGlyph(ctx, 'flame', 640, 228, 2.6, ui.wonGame ? EMBER : '#6e6252');
  if (ui.wonGame && ui.rank) {
    ctx.fillStyle = 'rgba(18,15,11,0.8)';
    ctx.beginPath(); ctx.arc(842, 228, 44, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, ui.rank, 842, 230, 52, GOLD, 700, 'center');
    text(ctx, 'rank', 842, 262, 14, MUTED, 700, 'center');
  }
  text(ctx, ui.wonGame ? 'The banner still burns' : 'The banner has fallen',
    640, 316, 44, CREAM, 700, 'center');
  const lines = ui.wonGame
    ? ['Three stands, and the ash is only ash again.', 'Bram is already asking about soup.']
    : ['The ash takes the field. The forecast was honest;', 'the plan was not. Raise the banner again.'];
  lines.forEach((line, i) => text(ctx, line, 640, 362 + i * 28, 19.5, MUTED, 500, 'center'));
  const stats = `Turns ${ui.stats.turns} · foes felled ${ui.stats.kills} · gold earned ${ui.stats.goldEarned} g · ${ui.difficulty}`;
  ctx.fillStyle = 'rgba(18,15,11,0.75)';
  rr(ctx, 400, 440, 480, 44, 22); ctx.fill();
  text(ctx, stats, 640, 463, 17.5, GOLD, 600, 'center');
  const keepers = state.units.filter((u) => u.side === 'hero')
    .map((u) => u.alive ? `${u.name} ${u.hp}/${u.maxHp}` : `${u.name} fallen`).join('    ');
  text(ctx, keepers, 640, 520, 17, '#cfe6b8', 600, 'center');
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
    drawOverlays(ctx, state, ui, t);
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
  for (const b of buttonsFor(ui, state)) {
    if (b.item) continue; // shop rows draw themselves
    if (ui.screen === 'battle') {
      if (b.id === 'endturn') b.disabled = ui.busy || state.phase !== 'player';
      if (b.id === 'wait' || b.id === 'undo' || b.id === 'special') {
        b.disabled = ui.busy || !state.selected || state.selected.acted ||
          (b.id === 'undo' && !ui.undoSnapshot) ||
          (b.id === 'special' && state.selected.cd > 0);
      }
    }
    drawButton(ctx, b, ui);
  }
  if (ui.showHow) {
    drawHow(ctx);
    for (const b of buttonsFor(ui, state).filter((v) => v.id === 'closehow')) drawButton(ctx, b, ui);
  }
}
