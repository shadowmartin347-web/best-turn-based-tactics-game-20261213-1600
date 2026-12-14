// Emberfall Tactics controller: input, activation flow, animation,
// enemy turns, campaign progression and the render loop.
import { ABILITIES, BOARD_H, BOARD_W, BOARD_X, BOARD_Y, CLASSES, TILE, UPGRADES } from './config.js';
import { describePlan, planActivation } from './ai.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { render, tileCenter, VIEW_H, VIEW_W } from './render.js';
import {
  abilityReady, addStatus, canTarget, checkMissionEnd, dist, forecast,
  hasLineOfSight, inBounds, missionScore, moveRange, pathTo, resolveAttack, shrineTiles,
  startActivation, terrainAt, useAbility,
} from './rules.js';
import { applyShot } from './shots.js';
import { activeUnit, beginRound, createCampaign, livingUnits, makeUnit, startMission, unitAt } from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const game = {
  campaign: createCampaign(params.get('seed') || 'emberfall'),
  state: null,
  phase: 'title',
  hover: null,
  hoverButton: null,
  hoverUnitId: null,
  focusUnit: null,
  forecastTargetId: null,
  abilityId: null,
  moveTiles: null,
  moveRangeCache: null,
  targetTiles: null,
  targetKind: null,
  aoePreview: null,
  pathPreview: null,
  particles: [],
  floaters: [],
  shake: 0,
  busy: false,
  undoSnapshot: null,
  upgradeChoices: null,
  help: false,
  prompt: '',
  time: 0,
};
game.state = startMission(game.campaign, 0);

function log(line) {
  game.state.log.push(line);
  if (game.state.log.length > 60) game.state.log.splice(0, game.state.log.length - 60);
}

function floater(x, y, textValue, color, size = 21) {
  const c = tileCenter(x, y);
  game.floaters.push({ x: c.cx, y: c.cy - 34, text: textValue, color, size, life: 1.25 });
}

function burst(x, y, color, count = 16, speed = 2.6) {
  const c = tileCenter(x, y);
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    game.particles.push({
      x: c.cx, y: c.cy - 8, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.2,
      r: 2 + Math.random() * 3.4, color, life: 0.75 + Math.random() * 0.5,
    });
  }
}

function processEvents(events) {
  for (const event of events) {
    const unit = game.state.units.find((u) => u.id === event.unitId);
    if (event.type === 'damage') {
      floater(event.x, event.y, `-${event.amount}`, event.kind === 'crit' ? '#ffd94d' : '#ff9a7a',
        event.kind === 'crit' ? 27 : 21);
      burst(event.x, event.y, event.kind === 'burn' ? '#f0763c' : '#e8b34b', event.kind === 'crit' ? 26 : 14);
      if (event.kind === 'crit') { sfx.crit(); game.shake = 7; } else sfx.hit();
    } else if (event.type === 'miss') {
      floater(event.x, event.y, 'MISS', '#c9d4e8', 18);
      sfx.miss();
    } else if (event.type === 'heal') {
      floater(event.x, event.y, `+${event.amount}`, '#7fe89a', 22);
      burst(event.x, event.y, '#7fe89a', 18, 1.8);
      sfx.heal();
    } else if (event.type === 'death') {
      burst(event.x, event.y, unit && unit.side === 'hero' ? '#ffd94d' : '#ff5a4d', 34, 3.6);
      floater(event.x, event.y, 'FALLEN', '#fff', 19);
      sfx.death();
      game.shake = Math.max(game.shake, 5);
    } else if (event.type === 'status') {
      floater(event.x, event.y, event.status.toUpperCase(), '#ffe9b0', 15);
    } else if (event.type === 'aoe') {
      const color = event.kind === 'fire' ? '#f0763c' : event.kind === 'smoke' ? '#b8b8c8' : '#dfe6ee';
      burst(event.x, event.y, color, 42, 4.2);
      if (event.kind === 'fire') { sfx.fire(); game.shake = Math.max(game.shake, 6); }
      if (event.kind === 'arrows') sfx.bow();
    } else if (event.type === 'teleport') {
      burst(event.fromX, event.fromY, '#f0763c', 24, 2.4);
      burst(event.x, event.y, '#ffb84d', 24, 2.4);
      sfx.fire();
    } else if (event.type === 'strike') {
      const attacker = game.state.units.find((u) => u.id === event.fromId);
      if (attacker && CLASSES[attacker.cls].range[1] > 1) sfx.bow(); else sfx.swing();
    }
  }
}

function refreshOverlays() {
  const state = game.state;
  const active = activeUnit(state);
  game.moveTiles = null;
  game.targetTiles = null;
  game.aoePreview = null;
  game.pathPreview = null;
  if (game.phase !== 'play' || !active || active.side !== 'hero' || game.busy) return;
  if (game.abilityId) {
    const ability = ABILITIES[game.abilityId];
    const tiles = new Set();
    if (ability.target === 'enemy' || ability.target === 'ally') {
      game.targetKind = ability.target;
      for (const unit of livingUnits(state)) {
        const ok = ability.target === 'enemy'
          ? canTarget(state, active, unit, ability.range)
          : unit.side === 'hero' && dist(active, unit) >= ability.range[0] && dist(active, unit) <= ability.range[1];
        if (ok) tiles.add(unit.x + ',' + unit.y);
      }
    } else if (ability.target === 'tile') {
      game.targetKind = 'enemy';
      for (let y = 0; y < BOARD_H; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          const d = Math.abs(x - active.x) + Math.abs(y - active.y);
          if (d < ability.range[0] || d > ability.range[1]) continue;
          if (!hasLineOfSight(state, active, { x, y })) continue;
          if (game.abilityId === 'emberStep' && (!terrainAt(state, x, y).pass || unitAt(state, x, y))) continue;
          tiles.add(x + ',' + y);
        }
      }
    }
    game.targetTiles = tiles;
    return;
  }
  if (active.ap > 0) {
    game.moveRangeCache = moveRange(state, active);
    game.moveTiles = new Set(game.moveRangeCache.cost.keys());
    game.moveTiles.delete(active.x + ',' + active.y);
    game.targetKind = 'enemy';
    const targets = new Set();
    for (const foe of livingUnits(state, 'enemy')) {
      if (canTarget(state, active, foe)) targets.add(foe.x + ',' + foe.y);
    }
    game.targetTiles = targets;
  }
}

function forecastView() {
  const active = activeUnit(game.state);
  if (!active || !game.forecastTargetId) return null;
  const target = game.state.units.find((u) => u.id === game.forecastTargetId);
  if (!target || !target.alive) return null;
  const fc = forecast(game.state, active, target);
  return { ...fc, attackerName: active.name, defenderName: target.name };
}

function hintText() {
  const active = activeUnit(game.state);
  if (game.phase !== 'play' || !active) return '';
  if (game.abilityId) {
    const ability = ABILITIES[game.abilityId];
    return `${ability.icon} ${ability.name}: ${ability.desc} Click a highlighted ${ability.target === 'tile' ? 'tile' : ability.target}. Esc cancels.`;
  }
  const cls = CLASSES[active.cls];
  return `${cls.blurb} ${active.ap} AP left. Blue = move, red = in weapon range. ` +
    `Cover and high ground change the forecast — check before you strike.`;
}

function buttons() {
  const list = [];
  if (game.help) {
    list.push({ id: 'closeHelp', label: 'Back to battle', x: 520, y: 648, w: 240, h: 48 });
    return list;
  }
  if (game.phase === 'title') {
    list.push({ id: 'start', label: '▶  Start Campaign', x: 480, y: 452, w: 320, h: 60, fontSize: 21 });
    list.push({ id: 'help', label: 'How to Play', x: 520, y: 530, w: 240, h: 50 });
    return list;
  }
  if (game.phase === 'briefing') {
    list.push({ id: 'begin', label: '⚔  Begin Mission', x: 500, y: 486, w: 280, h: 58, fontSize: 20 });
    return list;
  }
  if (game.phase === 'victory' && game.upgradeChoices) {
    game.upgradeChoices.forEach((upgrade, i) => {
      list.push({
        id: 'upgrade:' + upgrade.id, label: upgrade.name, sub: upgrade.desc,
        x: 330 + i * 215, y: 548, w: 205, h: 72, fontSize: 15,
      });
    });
    return list;
  }
  if (game.phase === 'victory' || game.phase === 'defeat' || game.phase === 'campaignEnd') {
    list.push({
      id: 'again',
      label: game.phase === 'campaignEnd' ? 'Play Again' : game.phase === 'defeat' ? 'Retry Campaign' : 'Continue',
      x: 520, y: 548, w: 240, h: 56, fontSize: 18,
    });
    return list;
  }
  const active = activeUnit(game.state);
  if (game.phase === 'play' && active && active.side === 'hero') {
    CLASSES[active.cls].abilities.forEach((abilityId, i) => {
      const ability = ABILITIES[abilityId];
      const cd = active.cooldowns[abilityId] || 0;
      list.push({
        id: 'ability:' + abilityId,
        label: `${ability.icon} ${ability.name}`,
        sub: cd > 0 ? `cooldown ${cd}` : ability.desc.length > 34 ? ability.desc.slice(0, 33) + '…' : ability.desc,
        x: 868 + i * 190, y: 496, w: 182, h: 50,
        disabled: cd > 0 || active.ap < ability.ap || game.busy,
        active: game.abilityId === abilityId, fontSize: 15,
      });
    });
    const actions = [
      ['defend', '⛨ Defend'], ['overwatch', '◎ Overwatch'],
      ['undo', '↩ Undo'], ['end', 'End ▶'],
    ];
    actions.forEach(([id, label], i) => {
      list.push({
        id, label, x: 868 + i * 95, y: 554, w: 88, h: 42, fontSize: 13.5,
        disabled: game.busy || (id === 'undo' && !game.undoSnapshot),
      });
    });
  }
  list.push({ id: 'help', label: '? Help', x: 1088, y: 716, w: 76, h: 36, fontSize: 13 });
  list.push({ id: 'mute', label: isMuted() ? '🔇' : '🔊', x: 1172, y: 716, w: 76, h: 36, fontSize: 14 });
  return list;
}

function endMissionIfOver() {
  const over = checkMissionEnd(game.state);
  if (!over) return false;
  game.busy = true;
  setTimeout(() => {
    game.busy = false;
    if (over === 'victory') {
      sfx.victory();
      // carry wounds + fallen into the campaign
      game.campaign.heroHp = {};
      for (const hero of game.state.units.filter((u) => u.side === 'hero')) {
        game.campaign.heroHp[hero.name] = hero.alive ? Math.min(hero.maxHp, hero.hp + 6) : 0;
        if (!hero.alive && !game.campaign.fallen.includes(hero.name)) game.campaign.fallen.push(hero.name);
      }
      game.campaign.totals.kills += game.state.stats.heroKills;
      game.campaign.totals.damage += game.state.stats.heroDamage;
      game.campaign.totals.rounds += game.state.round;
      if (game.state.missionIndex >= 2) {
        game.phase = 'campaignEnd';
        game.upgradeChoices = null;
      } else {
        const pool = UPGRADES.filter((u) => !game.campaign.upgradesTaken.includes(u.id));
        game.upgradeChoices = [pool[0], pool[2], pool[4]].filter(Boolean);
        game.phase = 'victory';
      }
    } else {
      sfx.defeat();
      game.phase = 'defeat';
    }
  }, 900);
  return true;
}

function maybeReinforcements() {
  const mission = game.state.mission;
  if (!mission.reinforcements || game.state.reinforcementsDone) return;
  if (game.state.round < mission.reinforcements.round) return;
  game.state.reinforcementsDone = true;
  for (const spec of mission.reinforcements.units) {
    if (!unitAt(game.state, spec.x, spec.y)) {
      const unit = makeUnit(spec.cls, spec.name, 'enemy', spec.x, spec.y);
      game.state.units.push(unit);
      burst(spec.x, spec.y, '#ff5a4d', 22, 2.6);
    }
  }
  log('Reinforcements pour through the east gate!');
  game.prompt = '⚠ Reinforcements have arrived from the east!';
}

function nextActivation() {
  if (endMissionIfOver()) return;
  const state = game.state;
  while (true) {
    if (!state.queue.length) {
      state.round += 1;
      beginRound(state);
      maybeReinforcements();
      log(`— Round ${state.round} —`);
    }
    const id = state.queue.shift();
    const unit = state.units.find((u) => u.id === id);
    if (!unit || !unit.alive) continue;
    state.activeId = unit.id;
    game.focusUnit = unit;
    game.forecastTargetId = null;
    game.abilityId = null;
    game.undoSnapshot = null;
    const { events, stunned } = startActivation(state, unit);
    processEvents(events);
    if (endMissionIfOver()) return;
    if (stunned) {
      unit.acted = true;
      continue;
    }
    sfx.turn();
    if (unit.side === 'enemy') {
      game.phase = 'enemy';
      game.prompt = `${unit.name} (${CLASSES[unit.cls].label}) is planning…`;
      refreshOverlays();
      setTimeout(() => runEnemy(unit), 520);
    } else {
      game.phase = 'play';
      game.prompt = `${unit.name}'s activation — 2 AP. Move, strike, or use an ability.`;
      refreshOverlays();
    }
    return;
  }
}

function finishActivation(unit) {
  unit.ap = 0;
  unit.acted = true;
  game.forecastTargetId = null;
  game.abilityId = null;
  game.undoSnapshot = null;
  // Seize objective: ending an activation on the shrine wakes it.
  if (game.state.mission.kind === 'seize' && unit.side === 'hero' && unit.alive) {
    if (shrineTiles(game.state).some((t) => t.x === unit.x && t.y === unit.y)) {
      game.state.seizeProgress += 1;
      burst(unit.x, unit.y, '#ffd94d', 36, 3);
      log(`${unit.name} holds the shrine (${game.state.seizeProgress}/2).`);
      game.prompt = `✦ The shrine wakes: ${game.state.seizeProgress}/2`;
    }
  }
  refreshOverlays();
  setTimeout(nextActivation, 340);
}

function animatePath(unit, path, done) {
  if (!path.length) { done(); return; }
  game.busy = true;
  refreshOverlays();
  let step = 0;
  const walk = () => {
    if (step >= path.length || !unit.alive) {
      unit.px = unit.x; unit.py = unit.y;
      game.busy = false;
      done();
      return;
    }
    const from = { x: unit.px, y: unit.py };
    const to = path[step];
    unit.facing = to.x >= unit.x ? 1 : -1;
    const started = performance.now();
    const slide = (now) => {
      const t = Math.min(1, (now - started) / 105);
      unit.px = from.x + (to.x - from.x) * t;
      unit.py = from.y + (to.y - from.y) * t;
      if (t < 1) { requestAnimationFrame(slide); return; }
      unit.x = to.x; unit.y = to.y; unit.px = to.x; unit.py = to.y;
      sfx.move();
      step += 1;
      // Overwatch fire interrupts movement.
      for (const watcher of livingUnits(game.state)) {
        if (watcher.side === unit.side || !watcher.status.overwatch) continue;
        if (canTarget(game.state, watcher, unit)) {
          delete watcher.status.overwatch;
          log(`${watcher.name} fires on overwatch!`);
          const result = resolveAttack(game.state, watcher, unit, { noCounter: true, scale: 0.8 });
          processEvents(result.events);
          game.undoSnapshot = null;
          if (!unit.alive) break;
        }
      }
      walk();
    };
    requestAnimationFrame(slide);
  };
  walk();
}

function afterHeroAction(unit) {
  refreshOverlays();
  if (endMissionIfOver()) return;
  if (unit.ap <= 0 || !unit.alive) finishActivation(unit);
  else game.prompt = `${unit.name} has ${unit.ap} AP left.`;
}

function heroMove(unit, x, y) {
  const path = pathTo(game.moveRangeCache, unit, x, y);
  if (!path || !path.length) return;
  game.undoSnapshot = { x: unit.x, y: unit.y, ap: unit.ap };
  unit.ap -= 1;
  game.forecastTargetId = null;
  animatePath(unit, path, () => afterHeroAction(unit));
}

function heroAttack(unit, target) {
  unit.ap -= 1;
  game.undoSnapshot = null;
  game.forecastTargetId = null;
  const result = resolveAttack(game.state, unit, target);
  processEvents(result.events);
  afterHeroAction(unit);
}

function heroAbility(unit, abilityId, target) {
  const ability = ABILITIES[abilityId];
  unit.ap -= ability.ap;
  game.undoSnapshot = null;
  game.abilityId = null;
  game.forecastTargetId = null;
  const events = useAbility(game.state, unit, abilityId, target);
  processEvents(events);
  afterHeroAction(unit);
}

function runEnemy(unit) {
  if (!unit.alive || game.state.over) { nextActivation(); return; }
  const plan = planActivation(game.state, unit);
  log(describePlan(game.state, unit, plan));
  game.prompt = describePlan(game.state, unit, plan);
  const spendMove = plan.path.length > 0;
  if (spendMove) unit.ap -= 1;
  animatePath(unit, plan.path, () => {
    if (!unit.alive) { finishActivation(unit); return; }
    if (endMissionIfOver()) return;
    if (plan.action && unit.ap > 0) {
      unit.ap -= 1;
      if (plan.action.kind === 'attack') {
        const target = game.state.units.find((u) => u.id === plan.action.targetId);
        if (target && target.alive && canTarget(game.state, unit, target)) {
          const result = resolveAttack(game.state, unit, target);
          processEvents(result.events);
        }
      } else if (plan.action.kind === 'ability') {
        const target = plan.action.targetId
          ? game.state.units.find((u) => u.id === plan.action.targetId) : unit;
        if (target) processEvents(useAbility(game.state, unit, plan.action.abilityId, target));
      }
    } else if (unit.ap > 0) {
      addStatus(game.state, unit, 'defend', 1, []);
      log(`${unit.name} defends.`);
    }
    setTimeout(() => finishActivation(unit), 420);
  });
}

function startCampaign() {
  game.campaign = createCampaign(params.get('seed') || 'emberfall');
  game.state = startMission(game.campaign, 0);
  game.phase = 'briefing';
  game.upgradeChoices = null;
  sfx.ui();
}

function beginMission() {
  game.phase = 'play';
  game.state.queue = [];
  game.state.activeId = null;
  game.state.round = 1;
  beginRound(game.state);
  sfx.ui();
  nextActivation();
}

function applyUpgrade(upgrade) {
  game.campaign.upgradesTaken.push(upgrade.id);
  const b = game.campaign.bonuses;
  if (upgrade.id === 'vigor') b.hp += 4;
  if (upgrade.id === 'keen') b.atk += 1;
  if (upgrade.id === 'swift') b.move += 1;
  if (upgrade.id === 'ward') b.def += 1;
  if (upgrade.id === 'focus') { b.skill += 6; b.crit += 5; }
  if (upgrade.id === 'secondWind') game.campaign.heroHp = null;
  game.campaign.missionIndex = game.state.missionIndex + 1;
  game.state = startMission(game.campaign, game.campaign.missionIndex);
  game.upgradeChoices = null;
  game.phase = 'briefing';
  sfx.victory();
}

function boardTileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const mx = (event.clientX - rect.left) * (VIEW_W / rect.width);
  const my = (event.clientY - rect.top) * (VIEW_H / rect.height);
  const x = Math.floor((mx - BOARD_X) / TILE);
  const y = Math.floor((my - BOARD_Y) / TILE);
  return { mx, my, tile: inBounds(x, y) ? { x, y } : null };
}

function handleButton(id) {
  const active = activeUnit(game.state);
  if (id === 'start' || id === 'again') { startCampaign(); return; }
  if (id === 'begin') { beginMission(); return; }
  if (id === 'help') { game.help = true; sfx.ui(); return; }
  if (id === 'closeHelp') { game.help = false; sfx.ui(); return; }
  if (id === 'mute') { setMuted(!isMuted()); return; }
  if (id.startsWith('upgrade:')) {
    const upgrade = UPGRADES.find((u) => u.id === id.slice(8));
    if (upgrade) applyUpgrade(upgrade);
    return;
  }
  if (!active || active.side !== 'hero' || game.busy) return;
  if (id.startsWith('ability:')) {
    const abilityId = id.slice(8);
    const ability = ABILITIES[abilityId];
    if (!abilityReady(active, abilityId) || active.ap < ability.ap) return;
    sfx.select();
    if (ability.target === 'self') heroAbility(active, abilityId, active);
    else {
      game.abilityId = game.abilityId === abilityId ? null : abilityId;
      game.forecastTargetId = null;
      refreshOverlays();
    }
    return;
  }
  if (id === 'defend') {
    addStatus(game.state, active, 'defend', 1, []);
    log(`${active.name} defends (+2 DEF).`);
    sfx.ui();
    finishActivation(active);
  } else if (id === 'overwatch') {
    addStatus(game.state, active, 'overwatch', 1, []);
    log(`${active.name} watches for movement.`);
    sfx.ui();
    finishActivation(active);
  } else if (id === 'undo' && game.undoSnapshot) {
    active.x = game.undoSnapshot.x; active.y = game.undoSnapshot.y;
    active.px = active.x; active.py = active.y;
    active.ap = game.undoSnapshot.ap;
    game.undoSnapshot = null;
    sfx.ui();
    refreshOverlays();
  } else if (id === 'end') {
    sfx.ui();
    finishActivation(active);
  }
}

function handleBoardClick(tile) {
  const active = activeUnit(game.state);
  if (game.phase !== 'play' || !active || active.side !== 'hero' || game.busy) return;
  const clicked = unitAt(game.state, tile.x, tile.y);
  if (game.abilityId) {
    const ability = ABILITIES[game.abilityId];
    if (!game.targetTiles || !game.targetTiles.has(tile.x + ',' + tile.y)) {
      game.abilityId = null;
      refreshOverlays();
      return;
    }
    if (ability.target === 'tile') heroAbility(active, game.abilityId, { x: tile.x, y: tile.y });
    else if (clicked) heroAbility(active, game.abilityId, clicked);
    return;
  }
  if (clicked && clicked.side === 'enemy') {
    if (!canTarget(game.state, active, clicked)) {
      game.focusUnit = clicked;
      game.prompt = `${clicked.name} is out of ${active.name}'s range (${CLASSES[active.cls].range.join('–')}) or behind a wall.`;
      sfx.ui();
      return;
    }
    if (game.forecastTargetId === clicked.id) heroAttack(active, clicked);
    else {
      game.forecastTargetId = clicked.id;
      game.focusUnit = clicked;
      sfx.select();
    }
    return;
  }
  if (clicked && clicked.side === 'hero') {
    game.focusUnit = clicked;
    sfx.select();
    return;
  }
  if (active.ap > 0 && game.moveTiles && game.moveTiles.has(tile.x + ',' + tile.y)) {
    heroMove(active, tile.x, tile.y);
  }
}

canvas.addEventListener('mousemove', (event) => {
  const { mx, my, tile } = boardTileFromEvent(event);
  game.hover = tile;
  game.hoverUnitId = tile ? (unitAt(game.state, tile.x, tile.y)?.id ?? null) : null;
  const hovered = buttons().find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
  game.hoverButton = hovered ? hovered.id : null;
  canvas.style.cursor = hovered ? 'pointer' : 'default';
  // path + AoE previews
  game.pathPreview = null;
  game.aoePreview = null;
  const active = activeUnit(game.state);
  if (tile && active && game.phase === 'play' && !game.busy) {
    if (game.abilityId && ABILITIES[game.abilityId].radius) {
      game.aoePreview = [];
      for (let y = 0; y < BOARD_H; y++) {
        for (let x = 0; x < BOARD_W; x++) {
          if (Math.abs(x - tile.x) + Math.abs(y - tile.y) <= ABILITIES[game.abilityId].radius) {
            game.aoePreview.push({ x, y });
          }
        }
      }
    } else if (!game.abilityId && game.moveRangeCache && game.moveTiles?.has(tile.x + ',' + tile.y)) {
      game.pathPreview = pathTo(game.moveRangeCache, active, tile.x, tile.y);
    }
  }
});

canvas.addEventListener('click', (event) => {
  const { mx, my, tile } = boardTileFromEvent(event);
  const button = buttons().find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h);
  if (button && !button.disabled) { handleButton(button.id); return; }
  if (tile && !game.help) handleBoardClick(tile);
});

window.addEventListener('keydown', (event) => {
  const keyName = event.key.toLowerCase();
  if (keyName === 'h') { game.help = !game.help; return; }
  if (keyName === 'm') { setMuted(!isMuted()); return; }
  if (game.help) { if (keyName === 'escape') game.help = false; return; }
  if (game.phase === 'title' && (keyName === 'enter' || keyName === ' ')) { startCampaign(); return; }
  if (game.phase === 'briefing' && keyName === 'enter') { beginMission(); return; }
  const active = activeUnit(game.state);
  if (game.phase !== 'play' || !active || active.side !== 'hero' || game.busy) return;
  const cursor = game.hover || { x: active.x, y: active.y };
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[keyName]) {
    event.preventDefault();
    const [dx, dy] = moves[keyName];
    game.hover = {
      x: Math.max(0, Math.min(BOARD_W - 1, cursor.x + dx)),
      y: Math.max(0, Math.min(BOARD_H - 1, cursor.y + dy)),
    };
    game.hoverUnitId = unitAt(game.state, game.hover.x, game.hover.y)?.id ?? null;
    if (game.moveRangeCache && game.moveTiles?.has(game.hover.x + ',' + game.hover.y)) {
      game.pathPreview = pathTo(game.moveRangeCache, active, game.hover.x, game.hover.y);
    } else game.pathPreview = null;
  } else if (keyName === 'enter') {
    if (game.hover) handleBoardClick(game.hover);
  } else if (keyName === 'escape') {
    game.abilityId = null;
    game.forecastTargetId = null;
    refreshOverlays();
  } else if (keyName === ' ') {
    event.preventDefault();
    finishActivation(active);
  } else if (keyName === 'tab') {
    event.preventDefault();
    const heroes = livingUnits(game.state, 'hero');
    const idx = heroes.findIndex((u) => u.id === (game.focusUnit?.id ?? active.id));
    game.focusUnit = heroes[(idx + 1) % heroes.length];
    game.hover = { x: game.focusUnit.x, y: game.focusUnit.y };
  } else if (keyName === '1' || keyName === '2') {
    const abilityId = CLASSES[active.cls].abilities[Number(keyName) - 1];
    if (abilityId) handleButton('ability:' + abilityId);
  } else if (keyName === 'o') handleButton('overwatch');
  else if (keyName === 'f') handleButton('defend');
  else if (keyName === 'u') handleButton('undo');
});

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  game.time = now;
  game.shake = Math.max(0, game.shake - dt * 26);
  for (const p of game.particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) { f.y -= dt * 34; f.life -= dt; }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  render(ctx, game.state, {
    phase: game.phase,
    time: game.time,
    hover: game.hover,
    hoverButton: game.hoverButton,
    hoverUnitId: game.hoverUnitId,
    focusUnit: game.focusUnit,
    forecast: forecastView(),
    hint: hintText(),
    moveTiles: game.moveTiles,
    targetTiles: game.targetTiles,
    targetKind: game.targetKind,
    aoePreview: game.aoePreview,
    pathPreview: game.pathPreview,
    buttons: buttons(),
    particles: game.particles,
    floaters: game.floaters,
    shake: game.shake,
    prompt: game.prompt,
    help: game.help,
    upgradeChoices: game.upgradeChoices,
    score: missionScore(game.state),
  });
  requestAnimationFrame(frame);
}

// Screenshot staging (?shot=1..4) and a small test hook.
const shot = params.get('shot');
if (shot) {
  applyShot(game, Number(shot), { startMission, beginRound, refreshOverlays, burst, floater });
}
window.__emberfall = { game, startCampaign, beginMission, nextActivation };
requestAnimationFrame(frame);
