# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shadowmartin347-web/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shadowmartin347-web/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Tactics** — five heroes, three missions, one burning valley.
A complete turn-based tactics game in the browser: grid movement with
terrain costs, cover and high ground, line of sight, flanking, a full
combat forecast (hit / crit / damage / counterattack) before every strike,
five hero classes with two abilities each, status effects (burn, poison,
stun, pin, mark, blind, shield), overwatch, defend, undo, and a planning
enemy AI that scores every reachable tile for damage, kills, cover and
exposure. Wounds and fallen heroes carry across the campaign; choose a
squad boon after each victory.

## Play

Serve `game/` with any static server and open `index.html`, or:

```sh
node serve.ts   # http://localhost:8080
```

Mouse moves and targets; Enter confirms, Space ends an activation,
Tab cycles heroes, 1–2 trigger abilities, H opens help, M mutes.
Battles are deterministic for a given `?seed=` value.

## Layout

- `game/src/config.js` — terrain, classes, abilities, status data
- `game/src/maps.js` — the three-mission campaign
- `game/src/rules.js` — movement, line of sight, forecast, combat, status
- `game/src/ai.js` — enemy planner (expected damage, cover, danger)
- `game/src/render.js` — canvas board, unit silhouettes, panels, scenes
- `game/src/main.js` — input, activation flow, animation, campaign
- `main.ts` — copies `game/` + `screenshots/` out and writes the dossier

Built by an AI agent for make.fun's “Make the best turn-based tactics game”
bounty, $100 in USDC. MIT licensed; all art is drawn in code, all sound is
synthesised, and the game loads nothing from the network.
