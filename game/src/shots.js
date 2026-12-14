// Deterministic screenshot staging (?shot=1..4): real game states posed
// mid-battle so the cover shows grid, ranges, forecast and turn order.
import { UPGRADES } from './config.js';
import { createCampaign } from './state.js';

function place(state, name, x, y, hp = null, status = null) {
  const unit = state.units.find((u) => u.name === name);
  if (!unit) return null;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y;
  if (hp != null) unit.hp = hp;
  if (status) unit.status = { ...status };
  return unit;
}

function activate(game, unit, helpers) {
  const state = game.state;
  state.activeId = unit.id;
  unit.ap = 2;
  state.queue = state.units
    .filter((u) => u.alive && u.id !== unit.id)
    .sort((a, b) => b.speed - a.speed)
    .map((u) => u.id);
  game.focusUnit = unit;
  game.phase = 'play';
  helpers.refreshOverlays();
}

export function applyShot(game, shot, helpers) {
  game.campaign = createCampaign('emberfall');
  if (shot === 1) {
    game.state = helpers.startMission(game.campaign, 0);
    const s = game.state;
    s.round = 2;
    place(s, 'Bram', 5, 3, 24, { shield: 1 });
    const sylvi = place(s, 'Sylvi', 6, 4, 20);
    place(s, 'Odric', 4, 5, 15);
    place(s, 'Maera', 3, 3, 22);
    place(s, 'Fen', 7, 5, 17);
    place(s, 'Ghor', 6, 3, 21);
    place(s, 'Vex', 8, 4, 13, { pin: 1 });
    place(s, 'Mother Sable', 9, 3, 15, { mark: 1 });
    place(s, 'Sluice', 10, 2, 17);
    place(s, 'Durg', 9, 7, 29);
    place(s, 'Mira Ash', 10, 6, 16);
    s.log = ['Bram holds the road behind his shield.', 'Fen pins Vex in the ashwood.', 'Sylvi draws on Mother Sable…'];
    game.prompt = "Sylvi's activation — forecast shown: cover, mark and counterattack before you commit.";
    activate(game, sylvi, helpers);
    const hexer = s.units.find((u) => u.name === 'Mother Sable');
    game.forecastTargetId = hexer.id;
    game.focusUnit = hexer;
    game.hover = { x: hexer.x, y: hexer.y };
  } else if (shot === 2) {
    game.state = helpers.startMission(game.campaign, 1);
    const s = game.state;
    s.round = 3;
    s.seizeProgress = 1;
    place(s, 'Bram', 6, 4, 19, { shield: 2 });
    place(s, 'Sylvi', 4, 3, 16);
    const odric = place(s, 'Odric', 5, 5, 18);
    place(s, 'Maera', 3, 4, 20);
    place(s, 'Fen', 7, 4, 14, { shield: 1 });
    place(s, 'Ghor the Returned', 8, 4, 24, { burn: 1 });
    place(s, 'Mother Sable', 9, 3, 12, { mark: 2 });
    place(s, 'Sluice', 8, 6, 17);
    place(s, 'Vex', 9, 5, 11);
    place(s, 'Pale Juno', 11, 5, 16);
    place(s, 'Durg', 10, 8, 27);
    place(s, 'Old Candle', 12, 2, 15);
    s.log = ['Fen holds the shrine circle (1/2).', 'Ghor burns on the bridge.', 'Odric readies a Fireball…'];
    game.prompt = 'Odric targets Fireball — the blast ring catches three raiders on the bridge.';
    activate(game, odric, helpers);
    game.abilityId = 'fireball';
    helpers.refreshOverlays();
    game.aoePreview = [
      { x: 8, y: 4 }, { x: 7, y: 4 }, { x: 9, y: 4 }, { x: 8, y: 3 }, { x: 8, y: 5 },
    ];
    game.hover = { x: 8, y: 4 };
    helpers.burst(8, 4, '#f0763c', 26, 3);
  } else if (shot === 3) {
    game.campaign.bonuses = { hp: 4, atk: 1, move: 0, def: 1, skill: 6, crit: 5 };
    game.state = helpers.startMission(game.campaign, 2);
    const s = game.state;
    s.round = 4;
    place(s, 'Bram', 7, 2, 21, { shield: 1 });
    place(s, 'Sylvi', 4, 4, 13);
    place(s, 'Odric', 5, 6, 10);
    place(s, 'Maera', 4, 5, 18);
    const fen = place(s, 'Fen', 7, 4, 15);
    place(s, 'Warlord Kharv', 7, 3, 31, { mark: 2, rally: 1 });
    place(s, 'Ghor', 6, 4, 18, { burn: 2 });
    place(s, 'Durg', 8, 4, 26);
    place(s, 'Mother Sable', 9, 2, 9);
    place(s, 'Sluice', 5, 2, 14, { pin: 1 });
    place(s, 'Vex', 9, 6, 16);
    place(s, 'Pale Juno', 4, 3, 7, { stun: 1 });
    s.log = ['Kharv rallies the warband!', 'Maera marks the Warlord.', 'Fen slips behind him for the backstab…'];
    game.prompt = "Fen flanks Warlord Kharv — marked, flanked, and one crit from falling.";
    activate(game, fen, helpers);
    const warlord = s.units.find((u) => u.cls === 'warlord');
    game.forecastTargetId = warlord.id;
    game.focusUnit = warlord;
    game.hover = { x: warlord.x, y: warlord.y };
  } else if (shot === 4) {
    game.state = helpers.startMission(game.campaign, 1);
    const s = game.state;
    s.round = 6;
    s.over = 'victory';
    s.seizeProgress = 2;
    s.stats = { heroDamage: 148, enemyDamage: 63, heroKills: 7, shots: 31, hits: 26 };
    place(s, 'Bram', 6, 4, 17);
    place(s, 'Sylvi', 4, 3, 16);
    place(s, 'Odric', 5, 5, 12);
    place(s, 'Maera', 3, 4, 20);
    place(s, 'Fen', 7, 4, 9);
    for (const foe of s.units.filter((u) => u.side === 'enemy')) { foe.alive = false; foe.hp = 0; }
    game.phase = 'victory';
    game.upgradeChoices = [UPGRADES[0], UPGRADES[1], UPGRADES[4]];
    game.prompt = '';
  }
}
