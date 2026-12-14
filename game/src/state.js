// Campaign + battle state construction and the initiative queue.
import { CLASSES } from './config.js';
import { HEROES, MISSIONS } from './maps.js';
import { makeRng, hashSeed } from './rng.js';

let nextId = 1;

export function makeUnit(cls, name, side, x, y, bonuses = {}) {
  const base = CLASSES[cls];
  const maxHp = base.hp + (bonuses.hp || 0);
  return {
    id: nextId++, cls, name, side, x, y,
    px: x, py: y, facing: side === 'hero' ? 1 : -1,
    maxHp, hp: maxHp,
    move: base.move + (bonuses.move || 0),
    atk: base.atk + (bonuses.atk || 0),
    def: base.def + (bonuses.def || 0),
    skill: base.skill + (bonuses.skill || 0),
    crit: base.crit + (bonuses.crit || 0),
    speed: base.speed,
    ap: 0, alive: true, acted: false,
    status: {}, cooldowns: {},
    kills: 0, damageDealt: 0,
  };
}

export function createCampaign(seedText = 'emberfall') {
  return {
    seedText,
    missionIndex: 0,
    bonuses: { hp: 0, atk: 0, move: 0, def: 0, skill: 0, crit: 0 },
    heroHp: null, // carried between missions (null = full)
    fallen: [],
    upgradesTaken: [],
    totals: { kills: 0, damage: 0, rounds: 0 },
  };
}

export function startMission(campaign, missionIndex = campaign.missionIndex) {
  const mission = MISSIONS[missionIndex];
  const rng = makeRng(hashSeed(campaign.seedText + ':' + mission.id));
  const units = [];
  HEROES.forEach((hero, i) => {
    const [x, y] = mission.heroes[i];
    const unit = makeUnit(hero.cls, hero.name, 'hero', x, y, campaign.bonuses);
    if (campaign.heroHp && campaign.heroHp[hero.name] != null) {
      unit.hp = Math.max(1, Math.min(unit.maxHp, campaign.heroHp[hero.name]));
    }
    if (campaign.fallen.includes(hero.name)) { unit.alive = false; unit.hp = 0; }
    units.push(unit);
  });
  for (const foe of mission.enemies) {
    units.push(makeUnit(foe.cls, foe.name, 'enemy', foe.x, foe.y));
  }
  const state = {
    campaign, mission, missionIndex, rng, units,
    round: 1, queue: [], activeId: null,
    seizeProgress: 0, reinforcementsDone: false,
    over: null, // 'victory' | 'defeat'
    log: [`${mission.title}`, mission.objective],
    stats: { heroDamage: 0, enemyDamage: 0, heroKills: 0, shots: 0, hits: 0 },
  };
  beginRound(state);
  return state;
}

export function livingUnits(state, side = null) {
  return state.units.filter((u) => u.alive && (!side || u.side === side));
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function activeUnit(state) {
  return state.units.find((u) => u.id === state.activeId) || null;
}

// Initiative: fastest first; heroes win ties so the player opens the story.
export function initiativeOrder(state) {
  return livingUnits(state)
    .slice()
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
}

export function beginRound(state) {
  state.queue = initiativeOrder(state).map((u) => u.id);
  for (const unit of state.units) unit.acted = false;
}

export function upcomingQueue(state) {
  const order = [];
  const active = activeUnit(state);
  if (active && active.alive) order.push(active);
  for (const id of state.queue) {
    const unit = state.units.find((u) => u.id === id);
    if (unit && unit.alive && unit.id !== state.activeId) order.push(unit);
  }
  return order;
}
