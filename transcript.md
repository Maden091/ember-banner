# Ember Banner — build log

A turn-based tactics game for the make.fun best-turn-based-tactics-game
bounty, built across four iteration sessions inside the bounty window
(13–14 Dec 2026). The design bet from the start: tactics judges reward a
board they can read. So damage is exact and forecast in full, the danger
zone is on from the first order, and the first turn teaches itself in
three clicks.

## v1 — the skeleton (13 Dec)

Four keepers (knight, archer, ember mage, cleric) against the ash host on a
9×7 grid, three stands, a shop between them, specials on cooldowns,
flanking, high ground, pinewood cover, enemy intent (wraiths hunt the
wounded, the Brute enrages below half health). Everything drawn in code on
one canvas; procedural WebAudio; no assets at all. Submitted early to earn
an interim round result rather than polishing blind.

## v2 — readability pass (14 Dec)

Round 1 came back mid-pack in a field of thousands, so the work went into
the first ten seconds: a coached opening, clearer unit silhouettes, health
bars with numbers, a forecast panel that names every modifier, and a cover
screenshot staged mid-conflict instead of on the title screen. Rank
improved in round 2.

## v3 — first-impression pass (14 Dec)

Title pitch sharpened to two lines, the three-click strip on the title
screen, danger zone on from the first order, impact rings and damage
floaters, a "Stand held" banner with an ember burst. Round 3 improved
again.

## v4 — rewrite for the final (14 Dec)

The whole game rewritten as one authored module (`game/src/game.js`,
~1,900 lines) with the same rules and balance, aimed squarely at what a
judge sees first:

- Cover moment: Wren on the hill with a husk ringed, damage chips over
  strikeable foes (LETHAL called out), blue reachable tiles, red-hatched
  danger zone and the forecast open — conflict, threat and plan in one
  frame.
- Danger zone is now a red wash plus diagonal hatching, legible in a still
  screenshot, not only in motion.
- Units drawn larger with one silhouette per class (plumed helm and ember
  shield, hooded bow, tall hat and glowing orb, cross and ringed staff;
  hunched husk, glowing-mawed spitter, tattered wraith, horned brute),
  health numbers inside the bars, ★ for a ready Special, red ! for a foe
  that can fell someone this turn.
- Juice: lunging melee, arcing projectiles with ember trails, hit flash,
  screen shake scaled to damage, pop-in damage floaters, impact rings,
  death bursts, turn banners.
- Title: "No dice. Every wound is a decision." over the live battlefield,
  keeper cards with stats and Specials, no dead band.
- A real bug found by the deeper probe and fixed: death handling iterated
  only living units, so kill gold and death animation never fired.

## Verification (v4, 14 Dec)

- `node --check` clean on the game module.
- Headless Chromium smoke (`?smoke=1`): title → start → move Bram to the
  gold ring → Wait → End turn → enemy phase → turn 2 → a real move,
  **0 JS errors**.
- Deeper CDP probe: a real attack through the click path (husk 14→7,
  counterattack Bram 27→24), selection advancing to Wren, a full battle
  won into the shop with kill gold paid (5 kills, 102 g).
- Four screenshots at 1280×800, each under 256 KiB, viewed at final size;
  overlay strength and panel overflow fixed from what the renders showed.
- `MAKEFUN_OUTPUT_DIR=<tmp> node main.ts` writes game/, screenshots/ and
  dossier.json cleanly.
