// Canvas renderer: board, terrain art, unit silhouettes, overlays,
// initiative rail, forecast card, buttons, log and full-screen scenes.
import { ABILITIES, BOARD_H, BOARD_W, BOARD_X, BOARD_Y, CLASSES, STATUS_INFO, TILE } from './config.js';
import { coverAt, effectiveAtk, effectiveDef, effectiveMove, terrainAt } from './rules.js';
import { activeUnit, livingUnits, upcomingQueue } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const PANEL_X = 852;
const PANEL_W = 404;

const INK = '#f3ead8';
const DIM = '#c9bda3';
const PANEL = 'rgba(24,20,28,0.92)';
const EDGE = '#6d5a3a';

function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

export function tileCenter(x, y) {
  return { cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size = 14, color = INK, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size = 14, color = INK, lineHeight = 19, weight = 500) {
  ctx.font = `${weight} ${size}px Georgia, serif`;
  const words = String(str).split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, color, 'left', weight);
      line = word; cy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, cy, size, color, 'left', weight);
  return cy + lineHeight;
}

function drawTerrain(ctx, state, x, y, time) {
  const ch = state.mission.map[y][x];
  const terrain = terrainAt(state, x, y);
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  ctx.fillStyle = (x + y) % 2 ? terrain.tint : terrain.tint2;
  ctx.fillRect(px, py, TILE, TILE);
  // ground speckle
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let i = 0; i < 5; i++) {
    const sx = px + 6 + tileHash(x, y, i) * (TILE - 12);
    const sy = py + 6 + tileHash(y, x, i + 9) * (TILE - 12);
    ctx.fillRect(sx, sy, 3, 2);
  }
  const { cx, cy } = tileCenter(x, y);
  if (ch === 'f') {
    for (let i = 0; i < 3; i++) {
      const tx = px + 14 + i * 17 + tileHash(x, y, i + 20) * 6;
      const ty = py + 40 - (i % 2) * 12;
      ctx.fillStyle = '#4a3520';
      ctx.fillRect(tx - 2, ty, 4, 12);
      ctx.fillStyle = i % 2 ? '#2c4a34' : '#35593e';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 30); ctx.lineTo(tx - 13, ty + 2); ctx.lineTo(tx + 13, ty + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(240,140,60,0.75)';
      ctx.beginPath(); ctx.arc(tx + 5, ty - 12, 2.2, 0, 7); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + TILE - 8); ctx.lineTo(cx, py + 12); ctx.lineTo(px + TILE - 6, py + TILE - 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 9, py + 26); ctx.lineTo(cx, py + 12); ctx.lineTo(cx + 9, py + 26); ctx.stroke();
    text(ctx, '▲', px + TILE - 11, py + 11, 11, '#ffe9b0', 'center', 700);
  } else if (ch === 'w') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 16 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + TILE - 8, wy);
      ctx.stroke();
    }
  } else if (ch === '#') {
    ctx.fillStyle = '#4c443a';
    ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 14);
    ctx.fillStyle = '#6a6052';
    ctx.fillRect(px + 4, py + 10, TILE - 8, 12);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 6, py + 26 + i * 12); ctx.lineTo(px + TILE - 6, py + 26 + i * 12);
      ctx.stroke();
    }
    ctx.fillStyle = '#3a342c';
    ctx.fillRect(px + 12, py + 2, 10, 12); ctx.fillRect(px + TILE - 22, py + 2, 10, 12);
  } else if (ch === 'c') {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(px + 10, py + 26, 24, 24);
    ctx.fillRect(px + 30, py + 14, 22, 22);
    ctx.strokeStyle = '#5c452a'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 10, py + 26, 24, 24);
    ctx.strokeRect(px + 30, py + 14, 22, 22);
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 26); ctx.lineTo(px + 34, py + 50);
    ctx.moveTo(px + 30, py + 14); ctx.lineTo(px + 52, py + 36);
    ctx.stroke();
  } else if (ch === 's') {
    const pulse = 0.6 + Math.sin(time / 420) * 0.25;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    grad.addColorStop(0, `rgba(255,190,90,${pulse})`);
    grad.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7); ctx.stroke();
    ctx.fillStyle = '#3c3049';
    ctx.fillRect(cx - 5, cy - 26, 10, 34);
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(cx, cy - 30, 6 + Math.sin(time / 300) * 1.6, 0, 7); ctx.fill();
    text(ctx, 'SHRINE', cx, py + TILE - 9, 10, '#ffe9b0', 'center', 800);
  } else if (ch === 'm') {
    ctx.fillStyle = 'rgba(30,50,44,0.55)';
    ctx.beginPath(); ctx.ellipse(cx - 8, cy + 8, 18, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 14, cy - 10, 13, 6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a9a6a'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const rx = px + 12 + i * 13;
      ctx.beginPath(); ctx.moveTo(rx, py + TILE - 8); ctx.lineTo(rx + 3, py + TILE - 24); ctx.stroke();
    }
  } else if (ch === 'r' || ch === 'b') {
    ctx.fillStyle = 'rgba(255,245,220,0.16)';
    ctx.fillRect(px, cy - 13, TILE, 26);
    ctx.strokeStyle = 'rgba(60,45,30,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, cy - 13); ctx.lineTo(px + TILE, cy - 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px, cy + 13); ctx.lineTo(px + TILE, cy + 13); ctx.stroke();
    if (ch === 'b') {
      ctx.fillStyle = '#5c5548';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 15, py + 4, 5, TILE - 8);
    }
  } else if (ch === 'g') {
    ctx.fillStyle = '#57432e';
    ctx.fillRect(px + 6, py + 6, 12, TILE - 10);
    ctx.fillRect(px + TILE - 18, py + 6, 12, TILE - 10);
    ctx.fillRect(px + 4, py + 4, TILE - 8, 12);
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(cx, py + 10, 4, 0, 7); ctx.fill();
    text(ctx, 'GATE', cx, py + TILE - 9, 10, '#ffe9b0', 'center', 800);
  }
  ctx.strokeStyle = 'rgba(20,16,12,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawUnitBody(ctx, unit, cx, cy, scale, time) {
  const cls = CLASSES[unit.cls];
  const bob = Math.sin(time / 480 + unit.id * 1.7) * 1.6;
  const y = cy + bob;
  const f = unit.facing || 1;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(f * scale, scale);
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? '#ffd94d' : '#ff5a4d';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 7, 0, 0, 7); ctx.stroke();

  const robe = (color, dark, width = 15, top = -6) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-width, 24); ctx.lineTo(-width * 0.55, top); ctx.lineTo(width * 0.55, top); ctx.lineTo(width, 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-width * 0.55, 8, width * 1.1, 4);
  };
  const head = (skin = '#e8c39a', hood = null) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -16, 8.5, 0, 7); ctx.fill();
    if (hood) {
      ctx.fillStyle = hood;
      ctx.beginPath(); ctx.arc(0, -18, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, -16); ctx.lineTo(0, -31); ctx.lineTo(10, -16); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#241a12';
    ctx.beginPath(); ctx.arc(3.5, -16, 1.4, 0, 7); ctx.fill();
  };
  const blade = (x, y0, len, angle = -0.7) => {
    ctx.save(); ctx.translate(x, y0); ctx.rotate(angle);
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(3, -len); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d4a22'; ctx.fillRect(-1, 0, 8, 4);
    ctx.restore();
  };

  switch (unit.cls) {
    case 'vanguard':
      robe(cls.color, cls.dark, 16, -8); head();
      ctx.fillStyle = '#c8ccd4'; ctx.beginPath(); ctx.arc(0, -19, 10, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e03c3c'; ctx.fillRect(-2, -34, 4, 10);
      ctx.fillStyle = '#8a5a1d';
      ctx.beginPath(); ctx.moveTo(-20, -8); ctx.lineTo(-9, -12); ctx.lineTo(-9, 14); ctx.lineTo(-20, 20); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2; ctx.stroke();
      blade(15, 2, 26);
      break;
    case 'ranger':
      robe(cls.color, cls.dark, 13, -6); head('#e8c39a', cls.dark);
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(15, -4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f3ead8'; ctx.lineWidth = 1.4;
      const bx = 15 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
      ctx.beginPath(); ctx.moveTo(bx, -4 - by); ctx.lineTo(bx, -4 + by); ctx.stroke();
      ctx.fillStyle = '#5c452a'; ctx.fillRect(-16, -12, 5, 16);
      break;
    case 'pyromancer':
      robe(cls.color, cls.dark, 15, -6); head('#d9a878', cls.dark);
      ctx.strokeStyle = '#5c3520'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 22); ctx.lineTo(19, -26); ctx.stroke();
      ctx.fillStyle = '#ffb84d';
      ctx.beginPath(); ctx.arc(19, -31, 7 + Math.sin(time / 160 + unit.id) * 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff0b0';
      ctx.beginPath(); ctx.arc(19, -31, 3.4, 0, 7); ctx.fill();
      break;
    case 'cleric':
      robe('#f6efdb', cls.dark, 15, -6); head();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(0, -29, 9, 3.4, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#7a5a2a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(14, 12); ctx.lineTo(20, -12); ctx.stroke();
      ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(21, -16, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = cls.dark; ctx.fillRect(-2, -2, 4, 12); ctx.fillRect(-6, 2, 12, 4);
      break;
    case 'rogue':
      robe(cls.color, cls.dark, 12, -2); head('#d9b48c', '#2c2140');
      blade(14, 8, 17, -1.15); blade(-14, 10, 15, 1.15);
      ctx.fillStyle = '#2c2140'; ctx.fillRect(-8, -13, 17, 5);
      break;
    case 'brute':
      robe(cls.color, cls.dark, 20, -10); head('#c98f6a');
      ctx.fillStyle = '#5c5548';
      ctx.beginPath(); ctx.arc(-17, -10, 9, 0, 7); ctx.arc(17, -10, 9, 0, 7); ctx.fill();
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(18, 14); ctx.lineTo(26, -18); ctx.stroke();
      ctx.fillStyle = '#8a8f98'; ctx.fillRect(18, -28, 17, 13);
      break;
    case 'stalker':
      robe(cls.color, cls.dark, 12, -4); head('#d9b48c', '#38182a');
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(17, 2, 10, -0.6, 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(-17, 4, 9, 1.6, 3.6); ctx.stroke();
      break;
    case 'hexer':
      robe(cls.color, cls.dark, 14, -6); head('#cbb8d9', '#241238');
      ctx.fillStyle = '#241238';
      ctx.beginPath(); ctx.moveTo(-13, -22); ctx.lineTo(2, -44); ctx.lineTo(13, -22); ctx.closePath(); ctx.fill();
      ctx.fillRect(-15, -24, 30, 4);
      ctx.strokeStyle = '#4a2a6e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 22); ctx.lineTo(18, -22); ctx.stroke();
      ctx.fillStyle = '#c89aff'; ctx.beginPath(); ctx.arc(18, -27, 5.5, 0, 7); ctx.fill();
      break;
    case 'spitter':
      ctx.fillStyle = cls.color;
      ctx.beginPath(); ctx.ellipse(0, 6, 17, 19, 0, 0, 7); ctx.fill();
      ctx.fillStyle = cls.dark;
      ctx.beginPath(); ctx.ellipse(3, 12, 10, 11, 0, 0, 7); ctx.fill();
      head('#b8cc8a');
      ctx.fillStyle = '#a8e05a';
      ctx.beginPath(); ctx.arc(11, -11, 4.5, 0, 7); ctx.fill();
      break;
    case 'warlord':
      robe(cls.color, cls.dark, 19, -10); head('#d9a878');
      ctx.fillStyle = '#2c2c34';
      ctx.beginPath(); ctx.arc(-18, -11, 10, 0, 7); ctx.arc(18, -11, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(i * 8 - 4, -24); ctx.lineTo(i * 8, -36); ctx.lineTo(i * 8 + 4, -24); ctx.closePath(); ctx.fill();
      }
      ctx.fillRect(-13, -26, 26, 5);
      ctx.strokeStyle = '#4a2a18'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(19, 18); ctx.lineTo(27, -20); ctx.stroke();
      ctx.fillStyle = '#cfd6df';
      ctx.beginPath(); ctx.moveTo(27, -28); ctx.quadraticCurveTo(44, -18, 30, -4); ctx.lineTo(24, -14); ctx.closePath(); ctx.fill();
      break;
    default:
      robe(cls.color, cls.dark); head();
  }
  ctx.restore();
}

function drawUnit(ctx, state, unit, view) {
  const { cx, cy } = tileCenter(unit.px, unit.py);
  const active = state.activeId === unit.id;
  if (active) {
    const pulse = 0.55 + Math.sin(view.time / 260) * 0.25;
    ctx.strokeStyle = `rgba(255,217,77,${pulse})`;
    ctx.lineWidth = 3.5;
    roundRect(ctx, BOARD_X + unit.x * TILE + 3, BOARD_Y + unit.y * TILE + 3, TILE - 6, TILE - 6, 9);
    ctx.stroke();
  }
  const scale = unit.cls === 'warlord' || unit.cls === 'brute' ? 1.08 : 0.96;
  drawUnitBody(ctx, unit, cx, cy - 2, scale, view.time);
  // HP bar
  const bw = 46, bx = cx - bw / 2, by = cy + 27;
  ctx.fillStyle = 'rgba(10,8,12,0.78)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.55 ? '#6ac46a' : frac > 0.28 ? '#e8b34b' : '#e03c3c';
  ctx.fillRect(bx, by, bw * frac, 6);
  text(ctx, `${unit.hp}`, cx, by + 3, 9.5, '#fff', 'center', 800);
  // AP pips for the active hero
  if (active && unit.side === 'hero') {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < unit.ap ? '#ffd94d' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cx - 8 + i * 16, cy - 42, 5, 0, 7); ctx.fill();
    }
  }
  // status tags
  const tags = Object.keys(unit.status).filter((s) => STATUS_INFO[s]);
  tags.slice(0, 3).forEach((status, i) => {
    const info = STATUS_INFO[status];
    const tx = cx - 24 + i * 24, ty = cy - 34;
    ctx.fillStyle = 'rgba(12,10,16,0.85)';
    roundRect(ctx, tx - 10, ty - 7, 20, 13, 4); ctx.fill();
    text(ctx, info.label.slice(0, 3), tx, ty, 8, info.color, 'center', 800);
  });
  if (view.hoverUnitId === unit.id || active) {
    text(ctx, unit.name, cx, cy - 50, 12.5, '#fff', 'center', 800);
  }
}

function drawBoard(ctx, state, view) {
  ctx.fillStyle = 'rgba(12,10,16,0.55)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, BOARD_W * TILE + 16, BOARD_H * TILE + 16, 14);
  ctx.fill();
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) drawTerrain(ctx, state, x, y, view.time);
  }
  // movement / targeting overlays
  if (view.moveTiles) {
    for (const tileKey of view.moveTiles) {
      const [x, y] = tileKey.split(',').map(Number);
      ctx.fillStyle = 'rgba(90,170,255,0.30)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(190,225,255,0.9)';
      ctx.beginPath();
      ctx.arc(BOARD_X + x * TILE + TILE / 2, BOARD_Y + y * TILE + TILE / 2, 3.4, 0, 7);
      ctx.fill();
    }
  }
  if (view.targetTiles) {
    for (const tileKey of view.targetTiles) {
      const [x, y] = tileKey.split(',').map(Number);
      ctx.fillStyle = view.targetKind === 'ally' ? 'rgba(110,230,140,0.30)' : 'rgba(255,90,70,0.32)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = view.targetKind === 'ally' ? '#6ee68c' : '#ff7a5c';
      ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X + x * TILE + 3, BOARD_Y + y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.aoePreview) {
    for (const tile of view.aoePreview) {
      ctx.fillStyle = 'rgba(255,150,50,0.42)';
      ctx.fillRect(BOARD_X + tile.x * TILE + 2, BOARD_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.pathPreview && view.pathPreview.length) {
    ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    const active = activeUnit(state);
    if (active) {
      const start = tileCenter(active.x, active.y);
      ctx.moveTo(start.cx, start.cy + 18);
      for (const step of view.pathPreview) {
        const c = tileCenter(step.x, step.y);
        ctx.lineTo(c.cx, c.cy + 18);
      }
      ctx.stroke();
    }
  }
  if (view.hover) {
    ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BOARD_X + view.hover.x * TILE + 2, BOARD_Y + view.hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  const sorted = livingUnits(state).slice().sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, state, unit, view);
  // particles + floaters
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of view.floaters || []) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.text, f.x, f.y, f.size || 20, f.color, 'center', 900);
  }
  ctx.globalAlpha = 1;
}

function drawButton(ctx, button, view) {
  const hovered = view.hoverButton === button.id;
  ctx.fillStyle = button.disabled ? 'rgba(60,54,66,0.85)' : hovered ? '#7a5c2e' : 'rgba(52,42,58,0.95)';
  roundRect(ctx, button.x, button.y, button.w, button.h, 8); ctx.fill();
  ctx.strokeStyle = button.active ? '#ffd94d' : EDGE;
  ctx.lineWidth = button.active ? 2.5 : 1.4;
  roundRect(ctx, button.x, button.y, button.w, button.h, 8); ctx.stroke();
  text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 - (button.sub ? 8 : 0),
    button.fontSize || 14.5, button.disabled ? '#8d8474' : INK, 'center', 700);
  if (button.sub) text(ctx, button.sub, button.x + button.w / 2, button.y + button.h / 2 + 11, 11, DIM, 'center', 500);
}

function drawPanel(ctx, state, view) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, PANEL_X, BOARD_Y - 8, PANEL_W, BOARD_H * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1.5;
  roundRect(ctx, PANEL_X, BOARD_Y - 8, PANEL_W, BOARD_H * TILE + 16, 14); ctx.stroke();
  const x = PANEL_X + 16;
  let y = BOARD_Y + 12;
  text(ctx, 'TURN ORDER', x, y, 13, '#ffd94d', 'left', 800);
  text(ctx, `ROUND ${state.round}`, PANEL_X + PANEL_W - 16, y, 13, DIM, 'right', 800);
  y += 24;
  const queue = upcomingQueue(state).slice(0, 7);
  queue.forEach((unit, i) => {
    const rowY = y + i * 27;
    const isActive = unit.id === state.activeId;
    ctx.fillStyle = isActive ? 'rgba(255,217,77,0.20)' : 'rgba(255,255,255,0.045)';
    roundRect(ctx, x, rowY - 13, PANEL_W - 32, 26, 7); ctx.fill();
    ctx.fillStyle = CLASSES[unit.cls].color;
    ctx.beginPath(); ctx.arc(x + 15, rowY, 10, 0, 7); ctx.fill();
    text(ctx, CLASSES[unit.cls].glyph, x + 15, rowY, 11, '#1c1420', 'center', 900);
    text(ctx, `${unit.name}`, x + 32, rowY, 13.5, unit.side === 'hero' ? INK : '#ffb0a0', 'left', 700);
    text(ctx, CLASSES[unit.cls].label, x + 150, rowY, 11.5, DIM, 'left', 500);
    text(ctx, `${unit.hp}/${unit.maxHp} HP`, PANEL_X + PANEL_W - 26, rowY, 12, DIM, 'right', 700);
    if (isActive) text(ctx, '▶', x + PANEL_W - 44, rowY, 12, '#ffd94d', 'center', 900);
  });
  y += 7 * 27 + 10;

  const active = activeUnit(state);
  const focus = view.focusUnit || active;
  if (focus) {
    const cls = CLASSES[focus.cls];
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    roundRect(ctx, x, y, PANEL_W - 32, 84, 10); ctx.fill();
    drawUnitBody(ctx, focus, x + 38, y + 44, 0.92, view.time);
    text(ctx, focus.name, x + 76, y + 18, 19, INK, 'left', 800);
    text(ctx, `${cls.label} · ${cls.weapon}`, x + 76, y + 39, 12.5, DIM, 'left', 500);
    const stats = `HP ${focus.hp}/${focus.maxHp}   ATK ${effectiveAtk(focus)}   DEF ${effectiveDef(focus)}   MOVE ${effectiveMove(focus)}   RNG ${cls.range[0]}–${cls.range[1]}`;
    text(ctx, stats, x + 76, y + 59, 13, '#ffe9b0', 'left', 700);
    const terrain = terrainAt(state, focus.x, focus.y);
    const cover = coverAt(state, focus);
    text(ctx, `${terrain.name}${cover ? ` · cover −${cover} hit` : ''}${terrain.elev ? ' · high ground' : ''}`,
      x + 76, y + 78, 12, DIM, 'left', 500);
    y += 94;
  }

  if (view.forecast) {
    const fc = view.forecast;
    ctx.fillStyle = 'rgba(90,30,24,0.88)';
    roundRect(ctx, x, y, PANEL_W - 32, 88, 10); ctx.fill();
    ctx.strokeStyle = '#ff7a5c'; ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, PANEL_W - 32, 88, 10); ctx.stroke();
    text(ctx, `⚔ ${fc.attackerName} → ${fc.defenderName}`, x + 14, y + 17, 15.5, '#ffd9c8', 'left', 800);
    text(ctx, `${fc.hit}% hit · ${fc.crit}% crit · ${fc.dmgLo}–${fc.dmgHi} dmg · expected ${fc.expected.toFixed(1)}${fc.lethal ? ' · LETHAL' : ''}`,
      x + 14, y + 40, 15, '#fff', 'left', 800);
    const notes = fc.notes.length ? fc.notes.join(' · ') : 'clean shot, no modifiers';
    text(ctx, notes, x + 14, y + 61, 12, '#f0c8b8', 'left', 500);
    text(ctx, fc.counter
      ? `Counter: ${fc.counter.hit}% for ${fc.counter.dmgLo}–${fc.counter.dmgHi} — click again / Enter to strike`
      : 'No counterattack — click again / Enter to strike',
    x + 14, y + 81, 12, '#ffe9b0', 'left', 600);
    y += 98;
  } else if (view.hint) {
    y = wrapText(ctx, view.hint, x, y + 8, PANEL_W - 32, 13.5, DIM, 18, 500) + 4;
  }

  for (const button of view.buttons || []) drawButton(ctx, button, view);

  // combat log pinned to panel bottom
  const logY = 606;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x, logY, PANEL_W - 32, 78, 9); ctx.fill();
  text(ctx, 'BATTLE LOG', x + 10, logY + 13, 10.5, '#ffd94d', 'left', 800);
  state.log.slice(-3).forEach((line, i) => {
    const clipped = line.length > 56 ? line.slice(0, 55) + '…' : line;
    text(ctx, clipped, x + 10, logY + 32 + i * 16, 11.5, DIM, 'left', 500);
  });
}

function drawTopBar(ctx, state, view) {
  ctx.fillStyle = 'rgba(18,14,22,0.94)';
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.fillStyle = '#e8763c';
  ctx.fillRect(0, 56, VIEW_W, 3);
  text(ctx, '🔥 EMBERFALL TACTICS', 24, 28, 24, '#ffd94d', 'left', 900);
  text(ctx, state.mission.title, 430, 20, 15, INK, 'left', 700);
  text(ctx, state.mission.objective, 430, 41, 12.5, DIM, 'left', 500);
  const heroes = livingUnits(state, 'hero').length;
  const enemies = livingUnits(state, 'enemy').length;
  let right = `Heroes ${heroes} · Enemies ${enemies}`;
  if (state.mission.kind === 'seize') right += ` · Shrine ${state.seizeProgress}/2`;
  text(ctx, right, VIEW_W - 24, 28, 15, '#ffe9b0', 'right', 800);
}

function drawBottomBar(ctx, state, view) {
  const y = BOARD_Y + BOARD_H * TILE + 16;
  ctx.fillStyle = 'rgba(18,14,22,0.92)';
  roundRect(ctx, 16, y, VIEW_W - 32, 52, 12); ctx.fill();
  const active = activeUnit(state);
  const prompt = view.prompt || (active
    ? active.side === 'hero'
      ? `${active.name}'s activation — blue tiles move (1 AP), click an enemy to preview, abilities below the forecast.`
      : `Enemy activation: ${active.name} is planning…`
    : '');
  text(ctx, prompt, 32, y + 17, 14.5, INK, 'left', 600);
  text(ctx, 'Mouse: move / target · Enter: confirm · Tab: next hero · Space: end activation · 1–2: abilities · H: help · M: mute',
    32, y + 38, 12, DIM, 'left', 500);
}

function drawSceneBackdrop(ctx, state, view) {
  // Dimmed live board behind title/briefing/victory so screenshots still
  // show the game itself.
  drawBoard(ctx, state, { ...view, moveTiles: null, targetTiles: null, buttons: [] });
  ctx.fillStyle = 'rgba(10,8,16,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, state, view) {
  drawSceneBackdrop(ctx, state, view);
  text(ctx, 'EMBERFALL', VIEW_W / 2, 168, 92, '#ffd94d', 'center', 900);
  text(ctx, 'T A C T I C S', VIEW_W / 2, 238, 44, '#f0763c', 'center', 900);
  text(ctx, 'Five heroes. Three missions. One burning valley.', VIEW_W / 2, 292, 21, INK, 'center', 600);
  const lines = [
    'Grid tactics with cover, high ground, line of sight and flanking.',
    'Every strike is forecast before you commit — hit, crit, damage, counter.',
    'Stun, pin, burn, mark and blind a planning enemy AI across 3 maps.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 344 + i * 30, 17, DIM, 'center', 500));
  for (const button of view.buttons || []) drawButton(ctx, button, view);
  text(ctx, 'Keyboard + mouse · deterministic battles · no downloads, plays offline',
    VIEW_W / 2, 716, 13.5, DIM, 'center', 500);
}

function drawBriefing(ctx, state, view) {
  drawSceneBackdrop(ctx, state, view);
  ctx.fillStyle = PANEL;
  roundRect(ctx, 290, 120, 700, 470, 18); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  roundRect(ctx, 290, 120, 700, 470, 18); ctx.stroke();
  text(ctx, state.mission.title, VIEW_W / 2, 172, 30, '#ffd94d', 'center', 900);
  text(ctx, state.mission.objective, VIEW_W / 2, 212, 17, '#ffb84d', 'center', 700);
  state.mission.briefing.forEach((line, i) => {
    text(ctx, line, VIEW_W / 2, 262 + i * 30, 17.5, INK, 'center', 500);
  });
  const squad = livingUnits(state, 'hero')
    .map((u) => `${u.name} the ${CLASSES[u.cls].label} (${u.hp} HP)`).join(' · ');
  wrapText(ctx, 'Squad: ' + squad, 350, 404, 580, 14.5, DIM, 20, 500);
  for (const button of view.buttons || []) drawButton(ctx, button, view);
}

function drawEndScene(ctx, state, view, victory) {
  drawSceneBackdrop(ctx, state, view);
  ctx.fillStyle = PANEL;
  roundRect(ctx, 300, 110, 680, 520, 18); ctx.fill();
  ctx.strokeStyle = victory ? '#ffd94d' : '#e03c3c'; ctx.lineWidth = 2.5;
  roundRect(ctx, 300, 110, 680, 520, 18); ctx.stroke();
  text(ctx, victory ? '⚑ VICTORY' : '☠ DEFEAT', VIEW_W / 2, 168, 54,
    victory ? '#ffd94d' : '#ff7a6a', 'center', 900);
  text(ctx, state.mission.title, VIEW_W / 2, 214, 18, INK, 'center', 700);
  const rows = [
    ['Rounds', state.round],
    ['Enemies defeated', state.stats.heroKills],
    ['Damage dealt', state.stats.heroDamage],
    ['Damage taken', state.stats.enemyDamage],
    ['Accuracy', state.stats.shots ? Math.round((state.stats.hits / state.stats.shots) * 100) + '%' : '—'],
    ['Heroes standing', livingUnits(state, 'hero').length + ' / 5'],
    ['Mission score', view.score ?? 0],
  ];
  rows.forEach(([label, value], i) => {
    const y = 262 + i * 34;
    text(ctx, label, 430, y, 16.5, DIM, 'left', 500);
    text(ctx, String(value), 850, y, 16.5, INK, 'right', 800);
  });
  if (view.upgradeChoices) {
    text(ctx, 'Choose a boon for the squad:', VIEW_W / 2, 522, 16, '#ffd94d', 'center', 800);
  }
  for (const button of view.buttons || []) drawButton(ctx, button, view);
}

function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(8,6,12,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = PANEL;
  roundRect(ctx, 240, 70, 800, 660, 18); ctx.fill();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  roundRect(ctx, 240, 70, 800, 660, 18); ctx.stroke();
  text(ctx, 'HOW TO PLAY', VIEW_W / 2, 116, 34, '#ffd94d', 'center', 900);
  const lines = [
    ['Activations', 'Units act in initiative order (right rail). Each activation has 2 AP: move, attack, ability, defend or overwatch.'],
    ['Forecast', 'Click an enemy to preview hit / crit / damage and the counterattack. Click again or press Enter to strike.'],
    ['Cover', 'Forest −25 hit, crates −30, shrine/gate −15/−20. Melee halves cover. Walls block line of sight.'],
    ['High ground', 'Attacking downhill: +10 hit, +5 crit. Bows lose accuracy past range 3.'],
    ['Flanking', 'Attack with an ally on the far side: +15 hit, +15 crit.'],
    ['Status', 'Burn/poison tick 3, stun skips, pin halves move, mark +20 hit taken, blind −30 hit, shield +3 DEF.'],
    ['Overwatch', 'End with a shot ready: the first enemy moving in range is fired on.'],
    ['Campaign', '3 missions, wounds carry over, a boon after each victory. Fallen heroes stay fallen.'],
    ['Keys', 'Arrows/WASD cursor · Enter confirm · Esc cancel · Space end · Tab next hero · 1–2 abilities · H help · M mute'],
  ];
  let y = 168;
  for (const [label, body] of lines) {
    text(ctx, label, 290, y, 16, '#ffb84d', 'left', 800);
    y = wrapText(ctx, body, 470, y, 520, 14.5, INK, 19, 500) + 12;
  }
  for (const button of view.buttons || []) drawButton(ctx, button, view);
}

export function render(ctx, state, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#241a2e');
  grad.addColorStop(0.55, '#1a1420');
  grad.addColorStop(1, '#120e16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // ember motes
  ctx.fillStyle = 'rgba(255,150,70,0.5)';
  for (let i = 0; i < 26; i++) {
    const x = (tileHash(i, 7) * VIEW_W + view.time / 90 * (1 + tileHash(i, 3))) % VIEW_W;
    const y = (tileHash(i, 11) * VIEW_H - view.time / 140) % VIEW_H;
    ctx.beginPath(); ctx.arc(x, (y + VIEW_H) % VIEW_H, 1.6, 0, 7); ctx.fill();
  }
  ctx.save();
  if (view.shake > 0) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  if (view.phase === 'title') drawTitle(ctx, state, view);
  else if (view.phase === 'briefing') drawBriefing(ctx, state, view);
  else if (view.phase === 'victory' || view.phase === 'campaignEnd') drawEndScene(ctx, state, view, true);
  else if (view.phase === 'defeat') drawEndScene(ctx, state, view, false);
  else {
    drawTopBar(ctx, state, view);
    drawBoard(ctx, state, view);
    drawBottomBar(ctx, state, view);
    drawPanel(ctx, state, view);
  }
  ctx.restore();
  if (view.help) drawHelp(ctx, view);
}
