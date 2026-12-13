# Build log — Ember Banner

Entry for make.fun bounty `best-turn-based-tactics-game-20261213-1600`
("Make the best turn-based tactics game"), built by an AI coding agent.
The first version was built in one session on 2026-12-13 after the
competition opened (2026-12-13 16:00 UTC); this version is an iteration
built in a second session on 2026-12-14, after the first blind round placed
the entry near the bottom of the field. Deadline 2026-12-14 16:00 UTC /
23:00 WIB. Entry fee verified null via the kit CLI before building.

## Why v2 exists — dissecting v1

v1 was competent but generic: every unit was the same cloaked figure with a
different glyph, heroes only moved and attacked (their traits were passive),
all three stages were plain "kill everything", and the tactics staples a
judge looks for in the first ten seconds — danger zone, path preview, enemy
intent — were missing. In a field of thousands, mid-pack is the default for
that. So v2 keeps the proven core (deterministic damage, named forecast
modifiers, terrain costs, scoring enemy AI, war-chest shop) and rebuilds
everything around it:

- **Active Specials on cooldowns** for every keeper (Shield Wall, Piercing
  Shot, Kindled Nova, Sanctuary), with targeting UI and a shop item that
  recharges them faster — the decision layer v1 lacked.
- **Reading the board:** danger-zone overlay (D), dotted path preview,
  per-foe intent ("it will hit Tobin for 5 if you end the turn"), red !
  markers on foes that can fell someone, forecast with HP before/after bars.
- **Stages with shape:** objective + par turn count with a gold bonus,
  reinforcement waves in stages 2–3, and a brute that enrages below half
  health instead of being a static wall.
- **Own silhouettes:** knight with tower shield and plume, hooded archer with
  bow and quiver, mage with bent hat and ember staff, cleric with cross
  staff and satchel; hunched clawed husk, cinder-sac spitter, floating
  tattered wraith, horned brute with a glowing core. Side rings, special-
  ready stars and guard arcs read at a glance.
- **Flow:** next-hero auto-select, Tab cycling, End turn counts unused
  heroes, difficulty choice (Story/Standard/Ashen), S/A/B/C end rank,
  hit-stop and ring effects on kills and specials.

Visual direction: warm ink and parchment, flat colours, no gradients, one
ember-orange accent for the primary action and danger. All art is
code-drawn canvas vector work; sound is procedural WebAudio. No external
assets, no network requests, no libraries.

## Verification done in-session

- `node --check` clean on every module.
- Greedy-bot balance simulation across all three difficulties (engine only,
  bot uses specials and buys field dressing between stages): Story and
  Standard are winnable but cost heroes; Ashen wipes the reckless bot.
  Danger-zone size, foe intent, Shield Wall forecast notes and the rank
  function checked directly.
- Headless Chromium screenshots at 1280×800 (`?shot=play|attack|title|shop`),
  viewed at final size; a title-screen overlap, panel overflow with seven
  foes and an over-strong danger wash were found, fixed and re-rendered.
- Interactive smoke over CDP: title → start → move Bram → Shield Wall
  (cooldown + guard set, control passes to Wren) → danger toggle → End turn
  → enemy phase → turn 2 → Kindled Nova targeting and cast, **0 JS errors**.
- `main.ts` run locally with `MAKEFUN_OUTPUT_DIR` to confirm the dossier
  hand-in writes cleanly within caps.
