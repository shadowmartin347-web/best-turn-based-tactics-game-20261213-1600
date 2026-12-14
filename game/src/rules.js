// Core tactics rules: terrain, movement, line of sight, combat forecast,
// attacks, abilities, status effects and mission end checks. Pure logic —
// the renderer and the headless tests both drive this file.
import { ABILITIES, BOARD_H, BOARD_W, CLASSES, TERRAIN } from './config.js';
import { livingUnits, unitAt } from './state.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN['#'];
  return TERRAIN[state.mission.map[y][x]] || TERRAIN['.'];
}

export function effectiveMove(unit) {
  let move = unit.move;
  if (unit.status.pin) move = Math.ceil(move / 2);
  return move;
}

export function effectiveDef(unit) {
  let def = unit.def;
  if (unit.status.shield) def += 3;
  if (unit.status.defend) def += 2;
  return def;
}

export function effectiveAtk(unit) {
  return unit.atk + (unit.status.rally ? 2 : 0);
}

// Dijkstra over terrain costs; occupied tiles block, allies may be passed.
export function moveRange(state, unit) {
  const budget = effectiveMove(unit);
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [[0, unit.x, unit.y]];
  while (frontier.length) {
    frontier.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = frontier.shift();
    if (c > (cost.get(key(x, y)) ?? Infinity)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(state, nx, ny);
      if (!terrain.pass) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const next = c + terrain.cost;
      if (next > budget) continue;
      if (next < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), next);
        prev.set(key(nx, ny), key(x, y));
        frontier.push([next, nx, ny]);
      }
    }
  }
  // Cannot end on an occupied tile.
  for (const [k] of [...cost]) {
    const [x, y] = k.split(',').map(Number);
    const occupant = unitAt(state, x, y);
    if (occupant && occupant.id !== unit.id) cost.delete(k);
  }
  return { cost, prev };
}

export function pathTo(range, unit, x, y) {
  const path = [];
  let cursor = key(x, y);
  if (!range.cost.has(cursor)) return null;
  while (cursor !== key(unit.x, unit.y)) {
    const [cx, cy] = cursor.split(',').map(Number);
    path.unshift({ x: cx, y: cy });
    cursor = range.prev.get(cursor);
    if (!cursor) return null;
  }
  return path;
}

// Bresenham line of sight; ruined walls block, forest does not (it covers).
export function hasLineOfSight(state, from, to) {
  let x0 = from.x, y0 = from.y;
  const x1 = to.x, y1 = to.y;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x0 === x1 && y0 === y1) return true;
    const interior = !(x0 === from.x && y0 === from.y);
    if (interior && terrainAt(state, x0, y0).los) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return true;
}

export function coverAt(state, unit) {
  return terrainAt(state, unit.x, unit.y).cover;
}

export function weaponRange(unit) {
  const [lo, hi] = CLASSES[unit.cls].range;
  return [lo, hi];
}

export function canTarget(state, attacker, defender, range = weaponRange(attacker)) {
  if (!defender.alive || attacker.side === defender.side) return false;
  const d = dist(attacker, defender);
  if (d < range[0] || d > range[1]) return false;
  if (d > 1 && !hasLineOfSight(state, attacker, defender)) return false;
  return true;
}

export function targetsInRange(state, unit, range = weaponRange(unit)) {
  return livingUnits(state).filter((other) => canTarget(state, unit, other, range));
}

// The forecast the player reads before committing: hit, crit, damage band,
// cover/elevation/flank breakdown and the counterattack they would eat.
export function forecast(state, attacker, defender, opts = {}) {
  const scale = opts.scale ?? 1;
  const d = dist(attacker, defender);
  const cover = d > 1 ? coverAt(state, defender) : Math.floor(coverAt(state, defender) / 2);
  const elevDiff = terrainAt(state, attacker.x, attacker.y).elev - terrainAt(state, defender.x, defender.y).elev;
  const flank = isFlanked(state, attacker, defender);
  const notes = [];
  let hit = attacker.skill;
  if (cover) { hit -= cover; notes.push(`cover −${cover}`); }
  if (elevDiff > 0) { hit += 10; notes.push('high ground +10'); }
  if (elevDiff < 0) { hit -= 10; notes.push('shooting uphill −10'); }
  if (d > 3) { hit -= (d - 3) * 5; notes.push(`long range −${(d - 3) * 5}`); }
  if (defender.status.mark) { hit += 20; notes.push('marked +20'); }
  if (attacker.status.blind) { hit -= 30; notes.push('blinded −30'); }
  if (flank) { hit += 15; notes.push('flanking +15'); }
  hit = Math.max(5, Math.min(100, hit));
  const crit = Math.min(80, attacker.crit + (flank ? 15 : 0) + (elevDiff > 0 ? 5 : 0));
  const base = Math.max(1, Math.round((effectiveAtk(attacker) - effectiveDef(defender)) * scale));
  const dmgLo = Math.max(1, base - 1);
  const dmgHi = base + 2;
  const expected = (hit / 100) * ((dmgLo + dmgHi) / 2) * (1 + crit / 200);
  let counter = null;
  if (!opts.noCounter && defender.hp > dmgHi && canTarget(state, defender, attacker)) {
    const back = forecast(state, defender, attacker, { noCounter: true, scale: 0.7 });
    counter = { hit: back.hit, dmgLo: back.dmgLo, dmgHi: back.dmgHi };
  }
  return { hit, crit, dmgLo, dmgHi, expected, cover, flank, notes, counter, lethal: dmgLo >= defender.hp };
}

// Flanked: an ally of the attacker stands on the defender's far side.
export function isFlanked(state, attacker, defender) {
  if (dist(attacker, defender) !== 1) return false;
  const opposite = { x: defender.x + (defender.x - attacker.x), y: defender.y + (defender.y - attacker.y) };
  const ally = unitAt(state, opposite.x, opposite.y);
  return Boolean(ally && ally.side === attacker.side && ally.id !== attacker.id);
}

function pushLog(state, line) {
  state.log.push(line);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function applyDamage(state, source, target, amount, events, kind = 'hit') {
  target.hp -= amount;
  if (source) {
    source.damageDealt += amount;
    if (source.side === 'hero') state.stats.heroDamage += amount;
    else state.stats.enemyDamage += amount;
  }
  events.push({ type: 'damage', unitId: target.id, amount, kind, x: target.x, y: target.y });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    target.status = {};
    if (source) {
      source.kills += 1;
      if (source.side === 'hero') state.stats.heroKills += 1;
    }
    events.push({ type: 'death', unitId: target.id, x: target.x, y: target.y });
    pushLog(state, `${target.name} falls${source ? ' to ' + source.name : ''}.`);
  }
  return amount;
}

// One attack roll. Returns animation events; mutates HP/status/log.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const fc = forecast(state, attacker, defender, opts);
  attacker.facing = defender.x >= attacker.x ? 1 : -1;
  state.stats.shots += 1;
  const roll = state.rng.int(1, 100);
  if (roll > fc.hit) {
    events.push({ type: 'miss', unitId: defender.id, x: defender.x, y: defender.y, fromId: attacker.id });
    pushLog(state, `${attacker.name} misses ${defender.name} (${fc.hit}%${fc.notes.length ? ', ' + fc.notes.join(', ') : ''}).`);
    return { events, hit: false, forecast: fc };
  }
  state.stats.hits += 1;
  const crit = state.rng.chance(fc.crit);
  let damage = state.rng.int(fc.dmgLo, fc.dmgHi);
  if (crit) damage = Math.round(damage * 1.5);
  events.push({ type: 'strike', fromId: attacker.id, unitId: defender.id, crit });
  applyDamage(state, attacker, defender, damage, events, crit ? 'crit' : 'hit');
  pushLog(state, `${attacker.name} hits ${defender.name} for ${damage}${crit ? ' CRIT' : ''}.`);
  if (opts.onHit && defender.alive) opts.onHit(defender, events);
  // Counterattack at 70% if the defender survives and can reach back.
  if (!opts.noCounter && defender.alive && canTarget(state, defender, attacker)) {
    const back = resolveAttack(state, defender, attacker, { noCounter: true, scale: 0.7 });
    events.push(...back.events);
  }
  return { events, hit: true, crit, damage, forecast: fc };
}

export function addStatus(state, unit, status, rounds, events) {
  unit.status[status] = Math.max(unit.status[status] || 0, rounds);
  events.push({ type: 'status', unitId: unit.id, status, x: unit.x, y: unit.y });
}

export function abilityReady(unit, abilityId) {
  return !(unit.cooldowns[abilityId] > 0);
}

// Execute an ability. target is a unit (enemy/ally/self) or {x,y} for tiles.
export function useAbility(state, unit, abilityId, target) {
  const ability = ABILITIES[abilityId];
  const events = [];
  unit.cooldowns[abilityId] = ability.cd + 1; // ticks down at activation start
  const aoe = (cx, cy, scale, onHit) => {
    for (const foe of livingUnits(state)) {
      if (foe.side === unit.side) continue;
      if (Math.abs(foe.x - cx) + Math.abs(foe.y - cy) <= (ability.radius || 0)) {
        const result = resolveAttack(state, unit, foe, { scale, noCounter: true, onHit });
        events.push(...result.events);
      }
    }
  };
  switch (abilityId) {
    case 'shieldBash': {
      const r = resolveAttack(state, unit, target, { scale: 0.6, noCounter: true });
      events.push(...r.events);
      if (r.hit && target.alive) { addStatus(state, target, 'stun', 1, events); pushLog(state, `${target.name} is STUNNED.`); }
      break;
    }
    case 'bulwark': {
      for (const ally of livingUnits(state, unit.side)) {
        if (dist(unit, ally) <= 1) addStatus(state, ally, 'shield', 2, events);
      }
      pushLog(state, `${unit.name} raises the Bulwark.`);
      break;
    }
    case 'pinningShot': {
      const r = resolveAttack(state, unit, target, { scale: 0.8, noCounter: true });
      events.push(...r.events);
      if (r.hit && target.alive) { addStatus(state, target, 'pin', 2, events); pushLog(state, `${target.name} is PINNED.`); }
      break;
    }
    case 'rainArrows':
      events.push({ type: 'aoe', x: target.x, y: target.y, radius: 1, kind: 'arrows' });
      aoe(target.x, target.y, 0.7);
      pushLog(state, `${unit.name} calls a Rain of Arrows.`);
      break;
    case 'fireball':
      events.push({ type: 'aoe', x: target.x, y: target.y, radius: 1, kind: 'fire' });
      aoe(target.x, target.y, 0.85, (foe, ev) => addStatus(state, foe, 'burn', 2, ev));
      pushLog(state, `${unit.name} hurls a Fireball.`);
      break;
    case 'emberStep': {
      events.push({ type: 'teleport', unitId: unit.id, fromX: unit.x, fromY: unit.y, x: target.x, y: target.y });
      unit.x = target.x; unit.y = target.y; unit.px = target.x; unit.py = target.y;
      addStatus(state, unit, 'shield', 2, events);
      pushLog(state, `${unit.name} steps through ember and smoke.`);
      break;
    }
    case 'mend': {
      const healed = Math.min(12, target.maxHp - target.hp);
      target.hp += healed;
      events.push({ type: 'heal', unitId: target.id, amount: healed, x: target.x, y: target.y });
      pushLog(state, `${unit.name} mends ${target.name} for ${healed}.`);
      break;
    }
    case 'smite': {
      const r = resolveAttack(state, unit, target, { scale: 0.9, noCounter: true });
      events.push(...r.events);
      if (target.alive) { addStatus(state, target, 'mark', 2, events); pushLog(state, `${target.name} is MARKED.`); }
      break;
    }
    case 'smokeBomb': {
      for (const foe of livingUnits(state)) {
        if (foe.side !== unit.side && dist(unit, foe) <= 1) addStatus(state, foe, 'blind', 1, events);
      }
      events.push({ type: 'aoe', x: unit.x, y: unit.y, radius: 1, kind: 'smoke' });
      pushLog(state, `${unit.name} vanishes in smoke.`);
      break;
    }
    case 'fanKnives': {
      for (const foe of livingUnits(state)) {
        if (foe.side !== unit.side && dist(unit, foe) <= 1) {
          const r = resolveAttack(state, unit, foe, { scale: 0.7, noCounter: true });
          events.push(...r.events);
        }
      }
      pushLog(state, `${unit.name} fans knives in a ring.`);
      break;
    }
    case 'hexMark':
      addStatus(state, target, 'mark', 2, events);
      pushLog(state, `${unit.name} hexes ${target.name}.`);
      break;
    case 'venom': {
      const r = resolveAttack(state, unit, target, { scale: 0.7, noCounter: true });
      events.push(...r.events);
      if (r.hit && target.alive) addStatus(state, target, 'poison', 2, events);
      break;
    }
    case 'rally': {
      for (const ally of livingUnits(state, unit.side)) addStatus(state, ally, 'rally', 2, events);
      pushLog(state, `${unit.name} rallies the warband!`);
      break;
    }
    default:
      break;
  }
  return events;
}

// Start-of-activation upkeep: DoT ticks, cooldowns, status decay, stun skip.
export function startActivation(state, unit) {
  const events = [];
  unit.ap = 2;
  delete unit.status.defend;
  delete unit.status.overwatch;
  for (const id of Object.keys(unit.cooldowns)) {
    if (unit.cooldowns[id] > 0) unit.cooldowns[id] -= 1;
  }
  for (const dot of ['burn', 'poison']) {
    if (unit.status[dot] && unit.alive) {
      applyDamage(state, null, unit, 3, events, dot);
      pushLog(state, `${unit.name} suffers 3 ${dot} damage.`);
    }
  }
  const stunned = Boolean(unit.status.stun) && unit.alive;
  if (stunned) pushLog(state, `${unit.name} is stunned and loses the activation.`);
  for (const status of Object.keys(unit.status)) {
    if (status === 'overwatch' || status === 'defend') continue;
    unit.status[status] -= 1;
    if (unit.status[status] <= 0) delete unit.status[status];
  }
  return { events, stunned: stunned || !unit.alive };
}

export function checkMissionEnd(state) {
  if (state.over) return state.over;
  const heroes = livingUnits(state, 'hero');
  const enemies = livingUnits(state, 'enemy');
  if (!heroes.length) state.over = 'defeat';
  else if (state.mission.kind === 'boss') {
    if (!enemies.some((u) => u.cls === 'warlord')) state.over = 'victory';
  } else if (!enemies.length) state.over = 'victory';
  else if (state.mission.kind === 'seize' && state.seizeProgress >= 2) state.over = 'victory';
  if (state.over === 'victory') pushLog(state, 'Victory! The valley breathes again.');
  if (state.over === 'defeat') pushLog(state, 'The squad has fallen. The embers go dark.');
  return state.over;
}

export function shrineTiles(state) {
  const tiles = [];
  state.mission.map.forEach((row, y) => {
    [...row].forEach((ch, x) => { if (ch === 's') tiles.push({ x, y }); });
  });
  return tiles;
}

export function missionScore(state) {
  const heroesAlive = livingUnits(state, 'hero').length;
  return Math.max(0,
    state.stats.heroKills * 150 +
    state.stats.heroDamage * 4 +
    heroesAlive * 200 -
    (state.round - 1) * 60 +
    (state.over === 'victory' ? 500 : 0));
}
