// Enemy planner: scores every reachable tile by expected damage, kill
// value, cover, elevation, exposure to counter-fire and objective pressure,
// then picks the best move + action pair. No randomness in the choice.
import { ABILITIES } from './config.js';
import {
  abilityReady, canTarget, coverAt, dist, forecast, moveRange, pathTo,
  shrineTiles, terrainAt, weaponRange,
} from './rules.js';
import { livingUnits } from './state.js';

const TARGET_VALUE = { cleric: 26, pyromancer: 24, ranger: 18, rogue: 16, vanguard: 8 };

function dangerAt(state, unit) {
  let danger = 0;
  for (const foe of livingUnits(state)) {
    if (foe.side === unit.side) continue;
    if (canTarget(state, foe, unit)) {
      danger += forecast(state, foe, unit, { noCounter: true }).expected;
    }
  }
  return danger;
}

function tileScore(state, unit, x, y) {
  const terrain = terrainAt(state, x, y);
  let score = coverAt(state, { x, y }) * 0.35 + terrain.elev * 5;
  const foes = livingUnits(state).filter((u) => u.side !== unit.side);
  const nearest = Math.min(...foes.map((foe) => Math.abs(foe.x - x) + Math.abs(foe.y - y)));
  score -= nearest * 1.1; // advance toward the fight
  if (state.mission.kind === 'seize') {
    for (const shrine of shrineTiles(state)) {
      const d = Math.abs(shrine.x - x) + Math.abs(shrine.y - y);
      if (d <= 2) score += (3 - d) * 7; // guard the circle
    }
  }
  if (unit.cls === 'warlord') score -= Math.max(0, 4 - nearest) * 2; // boss keeps some distance early
  return score;
}

function actionScore(state, unit, action) {
  if (!action) return 0;
  if (action.kind === 'attack') {
    const target = state.units.find((u) => u.id === action.targetId);
    const fc = forecast(state, unit, target);
    let score = fc.expected * 11 + (TARGET_VALUE[target.cls] || 10);
    if (fc.lethal) score += 70;
    else if (target.hp <= fc.dmgHi) score += 34;
    if (fc.counter) score -= fc.counter.hit / 100 * ((fc.counter.dmgLo + fc.counter.dmgHi) / 2) * 6;
    return score;
  }
  if (action.kind === 'ability') {
    const target = state.units.find((u) => u.id === action.targetId);
    if (action.abilityId === 'rally') return 46;
    if (action.abilityId === 'hexMark') return target && !target.status.mark ? 38 : 4;
    if (action.abilityId === 'venom' && target) {
      const fc = forecast(state, unit, target, { scale: 0.7, noCounter: true });
      return fc.expected * 10 + (target.status.poison ? 0 : 22);
    }
  }
  return 0;
}

function bestActionFrom(state, unit) {
  const options = [null];
  for (const foe of livingUnits(state)) {
    if (foe.side === unit.side) continue;
    if (canTarget(state, unit, foe)) options.push({ kind: 'attack', targetId: foe.id });
  }
  for (const abilityId of (unit.cls === 'warlord' ? ['rally'] : unit.cls === 'hexer' ? ['hexMark'] : unit.cls === 'spitter' ? ['venom'] : [])) {
    if (!abilityReady(unit, abilityId)) continue;
    const ability = ABILITIES[abilityId];
    if (ability.target === 'self') options.push({ kind: 'ability', abilityId });
    else {
      for (const foe of livingUnits(state)) {
        if (foe.side !== unit.side && canTarget(state, unit, foe, ability.range)) {
          options.push({ kind: 'ability', abilityId, targetId: foe.id });
        }
      }
    }
  }
  let best = null, bestScore = 6; // threshold: otherwise reposition/defend
  for (const option of options) {
    const score = actionScore(state, unit, option);
    if (score > bestScore) { bestScore = score; best = option; }
  }
  return { action: best, score: best ? bestScore : 0 };
}

export function planActivation(state, unit) {
  const range = moveRange(state, unit);
  const origin = { x: unit.x, y: unit.y };
  let best = null;
  for (const [tileKey] of range.cost) {
    const [x, y] = tileKey.split(',').map(Number);
    unit.x = x; unit.y = y;
    const { action, score: actScore } = bestActionFrom(state, unit);
    const danger = dangerAt(state, unit);
    const wounded = unit.hp / unit.maxHp < 0.35;
    let total = tileScore(state, unit, x, y) + actScore - danger * (wounded ? 7.5 : 4.6);
    if (x === origin.x && y === origin.y) total += 2; // prefer acting in place
    if (!best || total > best.total) {
      best = { x, y, action, total, danger };
    }
  }
  unit.x = origin.x; unit.y = origin.y;
  const path = pathTo(range, unit, best.x, best.y) || [];
  return { path, dest: { x: best.x, y: best.y }, action: best.action, score: best.total };
}

// Human-readable intent for the combat log / dossier of behaviour.
export function describePlan(state, unit, plan) {
  const dest = plan.path.length ? `moves to ${plan.dest.x + 1},${plan.dest.y + 1}` : 'holds position';
  if (!plan.action) return `${unit.name} ${dest} and defends.`;
  if (plan.action.kind === 'attack') {
    const target = state.units.find((u) => u.id === plan.action.targetId);
    return `${unit.name} ${dest} and attacks ${target ? target.name : '?'}.`;
  }
  return `${unit.name} ${dest} and uses ${ABILITIES[plan.action.abilityId].name}.`;
}

export { dist, weaponRange };
