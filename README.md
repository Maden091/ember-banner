[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Maden091/ember-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Maden091/ember-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ember Banner

[![make.fun bounty](https://img.shields.io/badge/make.fun-best--turn--based--tactics--game-orange)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22-blue)](package.json)

A turn-based tactics game for the [make.fun "best turn-based tactics game"
bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Four banner-keepers — a knight, an archer, an ember mage and a field cleric —
make three stands against the ash host on a 9×7 grid. Damage is exact and
forecast before you commit, so every loss is a decision you made.

![Ember Banner gameplay](screenshots/1-play.jpg)

## How to play

- **Your turn.** Click a hero; blue tiles are where they can move (pinewood
  and hills cost 2 to enter). Then click a red-ringed enemy to attack, or
  Wait. Every hero moves and acts once per turn; press **End turn** when all
  four are done. **Undo move** takes back a move before you act.
- **Exact damage, no dice.** Attack − armour − pinewood cover, **+2 if an
  ally already stands beside your target** (flanking), **+1 and +1 range**
  for ranged units on a hill. The side panel forecasts every blow, including
  the counterattack, and names every modifier.
- **The four keepers.**
  - **Bram, Knight** — Bulwark: adjacent allies take 1 less damage.
  - **Wren, Archer** — shoots 2–3 tiles; from a hill, 2–4 and harder.
  - **Sella, Ember Mage** — Ember Nova splashes 3 damage onto enemies
    standing beside her target.
  - **Tobin, Field Cleric** — mends an ally for 9 HP instead of attacking.
- **The ash host** plays to win: husks shamble, cinder spitters lob from two
  tiles, pale wraiths run down whoever is already hurt, and the cinder brute
  is a wall. They take kills first, then the cleric — read them and bait them.
- **Three stands, one war chest.** The Ford at Dusk, the Pinewood Ambush,
  and the Ashen Court. Kills pay gold; between stages the shop sells field
  dressing (heal), sharpening (+1 attack), a reinforced banner (+3 max HP)
  and marching boots (+1 movement) for the whole party. Fallen heroes return
  at half health for the next stand; lose all four in one battle and the
  banner falls.

![Facing the Cinder Brute](screenshots/2-attack.jpg)

## Running it

No build step, no dependencies, no network. Either open `game/index.html`
through any static file server, or:

```sh
node serve.ts        # http://127.0.0.1:8080
```

Keyboard: Enter/Space ends the turn, W waits, Esc deselects, M mutes.
Sound is procedural WebAudio — there are no audio or image assets at all;
every unit, pine and river is drawn in code on a canvas.

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (`data.js` classes/stages/shop, `engine.js` rules and enemy AI,
  `render.js` all drawing, `audio.js` procedural sound, `main.js` input,
  animation and the turn loop). Screenshot staging lives behind
  `?shot=play|attack|title|shop` (see `shots.json`).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library in `vendor/` (copied from the kit unchanged).
- `screenshots/` — four real renders of the game at 1280×800; the first by
  name is the cover.
- `transcript.md` — the build log for this entry.

## License

MIT — see [LICENSE](LICENSE).
