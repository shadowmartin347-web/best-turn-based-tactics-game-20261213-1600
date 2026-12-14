// Emberfall Tactics — static balance data: terrain, classes, abilities.
export const BOARD_W = 13;
export const BOARD_H = 10;
export const TILE = 62;
export const BOARD_X = 24;
export const BOARD_Y = 72;

export const TERRAIN = {
  '.': { name: 'Emberfield', cost: 1, cover: 0, elev: 0, pass: true, los: false, tint: '#5d6b3f', tint2: '#66754a' },
  r: { name: 'Old Road', cost: 1, cover: 0, elev: 0, pass: true, los: false, tint: '#8a7a5c', tint2: '#94835f' },
  f: { name: 'Ashwood', cost: 2, cover: 25, elev: 0, pass: true, los: false, tint: '#39543c', tint2: '#40604a' },
  h: { name: 'High Ground', cost: 2, cover: 10, elev: 1, pass: true, los: false, tint: '#7d7350', tint2: '#8a7f58' },
  m: { name: 'Cinder Marsh', cost: 3, cover: 5, elev: 0, pass: true, los: false, tint: '#4c5a4e', tint2: '#55665a' },
  c: { name: 'Supply Crates', cost: 2, cover: 30, elev: 0, pass: true, los: false, tint: '#6e5c40', tint2: '#7a6748' },
  s: { name: 'Shrine of Sparks', cost: 1, cover: 15, elev: 1, pass: true, los: false, tint: '#7a6a8f', tint2: '#87779c' },
  b: { name: 'Stone Bridge', cost: 1, cover: 0, elev: 0, pass: true, los: false, tint: '#7c7668', tint2: '#8a8474' },
  w: { name: 'River', cost: 99, cover: 0, elev: 0, pass: false, los: false, tint: '#2e5a74', tint2: '#356a87' },
  '#': { name: 'Ruined Wall', cost: 99, cover: 0, elev: 2, pass: false, los: true, tint: '#5a5248', tint2: '#665e52' },
  g: { name: 'Gatehouse', cost: 1, cover: 20, elev: 1, pass: true, los: false, tint: '#6d5a44', tint2: '#7a674e' },
};

export const CLASSES = {
  vanguard: {
    label: 'Vanguard', hp: 30, move: 4, atk: 9, def: 4, skill: 88, crit: 5, speed: 6,
    range: [1, 1], weapon: 'Emberbrand', color: '#e8b34b', dark: '#8a5a1d', glyph: 'V',
    blurb: 'Armoured front line. Stuns, shields allies, holds the gate.',
    abilities: ['shieldBash', 'bulwark'],
  },
  ranger: {
    label: 'Ranger', hp: 20, move: 5, atk: 8, def: 1, skill: 92, crit: 15, speed: 9,
    range: [2, 4], weapon: 'Longbow', color: '#7fc46a', dark: '#3d6b2f', glyph: 'R',
    blurb: 'Long-range bow. Pins runners and rains arrows on clusters.',
    abilities: ['pinningShot', 'rainArrows'],
  },
  pyromancer: {
    label: 'Pyromancer', hp: 18, move: 4, atk: 10, def: 0, skill: 86, crit: 10, speed: 7,
    range: [1, 3], weapon: 'Cinder Staff', color: '#f0763c', dark: '#8f3a17', glyph: 'P',
    blurb: 'Area fire that keeps burning. Fragile, decisive.',
    abilities: ['fireball', 'emberStep'],
  },
  cleric: {
    label: 'Cleric', hp: 22, move: 4, atk: 7, def: 2, skill: 90, crit: 5, speed: 8,
    range: [1, 2], weapon: 'Dawn Mace', color: '#f2e3b3', dark: '#9a7f35', glyph: 'C',
    blurb: 'Heals the squad and marks priority targets for everyone.',
    abilities: ['mend', 'smite'],
  },
  rogue: {
    label: 'Rogue', hp: 20, move: 6, atk: 9, def: 1, skill: 94, crit: 25, speed: 11,
    range: [1, 1], weapon: 'Twin Fangs', color: '#9a7fd4', dark: '#4c3676', glyph: 'G',
    blurb: 'Fastest blade. Backstabs, smoke, knives for the whole ring.',
    abilities: ['smokeBomb', 'fanKnives'],
  },
  brute: {
    label: 'Cinder Brute', hp: 29, move: 4, atk: 9, def: 3, skill: 80, crit: 5, speed: 5,
    range: [1, 1], weapon: 'Maul', color: '#c45a4a', dark: '#6e2a20', glyph: 'B',
    blurb: 'Slow wall of muscle.', abilities: [],
  },
  stalker: {
    label: 'Ash Stalker', hp: 16, move: 6, atk: 7, def: 1, skill: 88, crit: 20, speed: 10,
    range: [1, 1], weapon: 'Hook Blades', color: '#b04a6e', dark: '#5e2138', glyph: 'S',
    blurb: 'Fast flanker.', abilities: [],
  },
  hexer: {
    label: 'Hexer', hp: 15, move: 4, atk: 7, def: 0, skill: 86, crit: 8, speed: 7,
    range: [1, 3], weapon: 'Hex Rod', color: '#7a4ab0', dark: '#3c2060', glyph: 'H',
    blurb: 'Marks your heroes for the pack.', abilities: ['hexMark'],
  },
  spitter: {
    label: 'Spitter', hp: 17, move: 4, atk: 6, def: 1, skill: 84, crit: 5, speed: 6,
    range: [2, 3], weapon: 'Venom Spit', color: '#8ab04a', dark: '#435c20', glyph: 'T',
    blurb: 'Poisons from range.', abilities: ['venom'],
  },
  warlord: {
    label: 'Warlord Kharv', hp: 46, move: 5, atk: 11, def: 4, skill: 88, crit: 12, speed: 8,
    range: [1, 2], weapon: 'Kingsbane Axe', color: '#e03c3c', dark: '#701414', glyph: 'K',
    blurb: 'The ash-king himself. Rallies his warband.', abilities: ['rally'],
  },
};

export const ABILITIES = {
  shieldBash: { name: 'Shield Bash', icon: '◈', ap: 1, cd: 2, target: 'enemy', range: [1, 1],
    desc: 'Strike for 60% damage and STUN (skip next activation).' },
  bulwark: { name: 'Bulwark', icon: '⛨', ap: 1, cd: 3, target: 'self', range: [0, 0],
    desc: 'You and adjacent allies gain SHIELD (+3 DEF, 2 rounds).' },
  pinningShot: { name: 'Pinning Shot', icon: '➶', ap: 1, cd: 2, target: 'enemy', range: [2, 4],
    desc: 'Shot that PINs: target move halved for 2 rounds.' },
  rainArrows: { name: 'Rain of Arrows', icon: '☂', ap: 1, cd: 3, target: 'tile', range: [2, 4], radius: 1,
    desc: 'Arrows fall on a tile and its neighbours (70% damage).' },
  fireball: { name: 'Fireball', icon: '✹', ap: 1, cd: 2, target: 'tile', range: [1, 3], radius: 1,
    desc: 'Blast a tile and neighbours; survivors BURN (3/round).' },
  emberStep: { name: 'Ember Step', icon: '♨', ap: 1, cd: 3, target: 'tile', range: [1, 3], radius: 0,
    desc: 'Teleport to a visible tile and gain SHIELD.' },
  mend: { name: 'Mend', icon: '✚', ap: 1, cd: 1, target: 'ally', range: [0, 3],
    desc: 'Restore 12 HP to an ally (or yourself).' },
  smite: { name: 'Smite', icon: '☀', ap: 1, cd: 2, target: 'enemy', range: [1, 2],
    desc: 'Holy strike that MARKs: +20 hit taken for 2 rounds.' },
  smokeBomb: { name: 'Smoke Bomb', icon: '☁', ap: 1, cd: 3, target: 'self', range: [0, 0],
    desc: 'Adjacent enemies are BLINDED (-30 hit, 1 round).' },
  fanKnives: { name: 'Fan of Knives', icon: '✦', ap: 1, cd: 3, target: 'self', range: [0, 0],
    desc: 'Hit every adjacent enemy for 70% damage.' },
  hexMark: { name: 'Hex Mark', icon: '☾', ap: 1, cd: 2, target: 'enemy', range: [1, 3],
    desc: 'Mark a hero: +20 hit taken.', enemyOnly: true },
  venom: { name: 'Venom Spit', icon: '☣', ap: 1, cd: 2, target: 'enemy', range: [2, 3],
    desc: 'Poison a hero (3/round).', enemyOnly: true },
  rally: { name: 'Rally', icon: '⚑', ap: 1, cd: 3, target: 'self', range: [0, 0],
    desc: 'Allies gain +2 ATK for 2 rounds.', enemyOnly: true },
};

export const STATUS_INFO = {
  burn: { label: 'BURN', color: '#f0763c', desc: '3 damage at activation start' },
  poison: { label: 'POISON', color: '#8ab04a', desc: '3 damage at activation start' },
  stun: { label: 'STUN', color: '#ffd94d', desc: 'Skips next activation' },
  pin: { label: 'PINNED', color: '#7fc46a', desc: 'Move halved' },
  shield: { label: 'SHIELD', color: '#6ab0e8', desc: '+3 DEF' },
  mark: { label: 'MARKED', color: '#f2e3b3', desc: '+20 hit taken' },
  blind: { label: 'BLIND', color: '#b8b8c8', desc: '-30 hit' },
  rally: { label: 'RALLIED', color: '#e03c3c', desc: '+2 ATK' },
  overwatch: { label: 'OVERWATCH', color: '#e8b34b', desc: 'Shoots the first enemy that moves in range' },
  defend: { label: 'DEFENDING', color: '#6ab0e8', desc: '+2 DEF until next activation' },
};

export const UPGRADES = [
  { id: 'vigor', name: 'Vigor of the Dawn', desc: 'Whole squad +4 max HP and heal 4.' },
  { id: 'keen', name: 'Keen Edges', desc: 'Whole squad +1 ATK.' },
  { id: 'swift', name: 'Swift Boots', desc: 'Whole squad +1 MOVE.' },
  { id: 'ward', name: 'Warded Cloaks', desc: 'Whole squad +1 DEF.' },
  { id: 'focus', name: 'Battle Focus', desc: 'Whole squad +6 SKILL and +5 CRIT.' },
  { id: 'secondWind', name: 'Second Wind', desc: 'Heal the squad to full before the next mission.' },
];
