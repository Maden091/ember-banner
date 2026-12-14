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
forecast before you commit, so every loss is a decision you made. Your first
turn is coached in three clicks: move Bram to the gold ring, press Wait to
hand over to Wren, then End turn — and the danger zone is on from the first
order, so the board is readable before anyone gets hurt.

![Ember Banner gameplay](screenshots/1-play.jpg)

## How to play

- **Your turn.** Click a hero (Tab cycles); blue tiles are where they can move
  and the dotted line previews the path. Then click a red-ringed enemy to
  attack, an ally to mend, or Wait. The next ready hero is selected for you,
  and End turn tells you how many heroes are still unused. **Undo** takes
  back a move before you act.
- **Specials.** Every keeper has an active ability on a cooldown (S key or
  the gold button; a ★ means ready):
  - **Bram, Knight — Shield Wall:** he and adjacent allies take 3 less
    damage until your next turn. (His Bulwark already shields neighbours by 1.)
  - **Wren, Archer — Piercing Shot:** range 2–4, +4 damage, no counterattack.
    From a hill her normal shots reach 2–4 and hit harder.
  - **Sella, Ember Mage — Kindled Nova:** blast a tile within 3; every foe on
    or beside it takes 6. Her normal attacks splash 3 onto neighbours.
  - **Tobin, Field Cleric — Sanctuary:** the whole party recovers 6 HP.
    His Mend heals one ally for 9 instead of attacking.
- **Exact damage, no dice.** Attack − armour − pinewood cover, **+2 if an
  ally already stands beside your target** (flanking), **+1 and +1 range**
  for ranged units on a hill. The side panel forecasts every blow with HP
  before and after, including the counterattack, and names every modifier.
- **Read the ash.** The danger zone starts **on** (press **D** to toggle) —
  every tile the host can strike next turn, tinted red. Hover a foe to read its intent; a red **!** means it can
  fell someone if you end the turn now. Husks shamble, cinder spitters lob
  from two tiles, pale wraiths run down whoever is already hurt, and the
  cinder brute **enrages below half health** (+2 attack, +1 move).
- **Three stands, one war chest.** The Ford at Dusk, the Pinewood Ambush and
  the Ashen Court — the later stands call **reinforcements** mid-battle, and
  beating the par turn count pays a gold bonus. Kills pay gold; between
  stages the shop sells field dressing (heal), sharpening (+1 attack), a
  reinforced banner (+3 max HP), marching boots (+1 movement) and dry
  kindling (Specials recharge faster) for the whole party. Fallen heroes
  return at half health for the next stand; lose all four in one battle and
  the banner falls. Win, and the end card grades your campaign S/A/B/C.
- **Difficulty** on the title screen: Story, Standard or Ashen.

![Facing the enraged Cinder Brute](screenshots/2-attack.jpg)

## Running it

No build step, no dependencies, no network. Either open `game/index.html`
through any static file server, or:

```sh
node serve.ts        # http://127.0.0.1:8080
```

Keyboard: Tab cycles heroes, S uses a Special, D toggles the danger zone,
Enter/Space ends the turn, W waits, Esc cancels/deselects, M mutes.
Sound is procedural WebAudio — there are no audio or image assets at all;
every knight, wraith, pine and river is drawn in code on a canvas, each
class with its own silhouette.

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (`data.js` classes/stages/shop, `engine.js` rules, danger zone, intent
  and enemy AI, `render.js` all drawing, `audio.js` procedural sound,
  `main.js` input, animation and the turn loop). Screenshot staging lives
  behind `?shot=play|attack|title|shop` (see `shots.json`).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library in `vendor/` (copied from the kit unchanged).
- `screenshots/` — four real renders of the game at 1280×800; the first by
  name is the cover.
- `transcript.md` — the build log for this entry.

## License

MIT — see [LICENSE](LICENSE).
