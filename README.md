[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Maden091/ember-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Maden091/ember-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ember Banner

[![make.fun bounty](https://img.shields.io/badge/make.fun-best--turn--based--tactics--game-orange)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22-blue)](package.json)

**No dice. Every wound is a decision.**

A turn-based tactics game for the [make.fun "best turn-based tactics game"
bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Four banner-keepers — Bram the knight, Wren the archer, Sella the ember mage
and Tobin the field cleric — make three stands against the ash host on a 9×7
grid: the Ford at Dusk, the Pinewood Ambush and the Ashen Court.

Damage is arithmetic, not luck. Before you commit to a blow, the forecast
panel shows the exact number, every modifier that produced it, the target's
HP before and after, and the counterattack coming back. The tiles the ash
host can strike next turn are hatched red from the very first order, so the
board is readable before anyone gets hurt. Your first turn is coached in
three clicks: move Bram to the gold ring (safe ground, outside the hatch),
press Wait to hand over to Wren, then End turn and watch the ash answer.

![Ember Banner — Wren on the hill, danger zone hatched, forecast open](screenshots/1-play.jpg)

## How to play

- **Your turn.** Click a keeper (Tab cycles); blue tiles are reachable and
  the dotted line previews the path. Then click a red-ringed foe to strike —
  the chip above it previews the damage, and says LETHAL when it kills — a
  green-ringed ally to mend, or Wait. The next ready keeper is selected for
  you, End turn counts who is still unused, and Undo takes back a move
  before you act.
- **Exact damage.** Attack − armour − pinewood cover, **+2 flanking** when an
  ally already stands beside your target, **+1 attack and +1 range** for Wren
  on a hill. Pinewood costs 2 to enter and gives cover; the river only
  crosses at the ford stones; ruins block the way.
- **Specials** (S key or the gold button; ★ means ready, then a cooldown):
  - **Bram — Shield Wall:** he and adjacent allies take 3 less damage until
    your next turn. His Bulwark already shields neighbours by 1.
  - **Wren — Piercing Shot:** range 2–4, +4 damage, no counterattack.
  - **Sella — Kindled Nova:** blast a tile within 3; every foe on or beside
    it takes 6. Her ordinary attacks splash 3 onto neighbours.
  - **Tobin — Sanctuary:** the whole party recovers 6 HP. His Mend heals one
    ally for 9 instead of attacking.
- **Read the ash.** The danger zone starts **on** (D toggles): every tile the
  host can strike next turn, washed and hatched red. A red **!** marks a foe
  that can fell someone if you end the turn now; hovering a foe reads its
  intent. Husks shamble at the nearest keeper, cinder spitters lob from
  exactly two tiles, pale wraiths run down whoever is already hurt, and the
  Cinder Brute **enrages below half health** (+2 attack, +1 move).
- **Three stands, one war chest.** Later stands call reinforcements
  mid-battle. Kills pay gold and beating the par turn count pays a bonus;
  between stands the shop sells field dressing (heal), sharpening (+1
  attack), a reinforced banner (+3 max HP), marching boots (+1 movement)
  and dry kindling (Specials recharge faster) for the whole party. Fallen
  keepers return at half health for the next stand; lose all four in one
  battle and the banner falls. Win, and the end card grades the campaign
  S/A/B/C.
- **Difficulty** on the title screen: Story, Standard or Ashen.

![The enraged Cinder Brute in the Ashen Court](screenshots/2-attack.jpg)

## Running it

No build step, no dependencies, no network, no assets — every knight, wraith,
pine and river is drawn in code on a canvas, and sound is procedural
WebAudio. Either serve `game/` with any static file server, or:

```sh
node serve.ts        # http://127.0.0.1:8080
```

Keyboard: Tab cycles keepers, S uses a Special, W waits, D toggles the
danger zone, Enter/Space ends the turn, Esc cancels aiming, M mutes.

## Layout

- `game/` — the playable game: `index.html` plus one ES module,
  `game/src/game.js` (data, rules, enemy intent, rendering, input and the
  turn loop). Screenshot staging lives behind `?shot=play|attack|title|shop`
  (see `shots.json`); `?smoke=1` plays the coached first turn by itself and
  reports into the status line for headless verification.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library in `vendor/` (copied from the kit unchanged).
- `screenshots/` — four real renders of the game at 1280×800; the first by
  name is the cover.
- `transcript.md` — the build log for this entry.

## License

MIT — see [LICENSE](LICENSE).
