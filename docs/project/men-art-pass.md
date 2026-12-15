# Art pass: Jun, Ren and Rowan

Open task. The women's pass runs first. Start this one after it merges.

## Owner feedback · 2026-12-14

- More masculine faces: a defined jaw and chin, heavier brows, a straighter nose bridge and a confident expression. Humanlike and good-looking, not doll-like.
- A fit, athletic build that reads in the silhouette: broader shoulders, a tapered waist, a chest that fills the garment.
- More detailed hair: groomed, layered cuts with partings, texture and sheen. Light stubble or a short beard where it suits the character.
- No floating hair. Each lock roots in the scalp or the hair mass, standing and in motion.
- More detailed clothing: seams, folds, trims, buttons, and tweed, knit or leather texture.
- Style reference: a sharply dressed, fit gentleman in tailored country wear. Keep it suitable for an all-ages game.

## Starting point

Branch `handoff/cast-men` holds commit `c567462`, 41 commits behind `main` on 2026-12-15 and conflicting in `figure.py` and three meshes. It holds an unfinished Agy pass on `scout.py`, `apprentice.py`, `keeper.py` and shared generator files (`portrait.py`, `figure.py`, `detail.py`, `trail.py`, `generate.py`). Nothing on it is verified. Rebase it on `main` after the women's pass, or restart from `main` and reuse only what holds up.

## Rules

- The men's recipes already set `bust` (chest) and `seat`. Shape the build with the [figure settings](../development.md#review-generated-mira) before you add body code to an outfit.
- Changes to shared generator files stay opt-in, so the women's exports still verify byte for byte with `bun run build:avatar --check`.
- Ask before you change joints or the rig, because they affect every character.
- Judge each look against `art/characters/archive/illustrated/` at equal height, not against the previous pass.

## Done when

1. `bun run review:cast jun ren rowan` shows the feedback above from front, three-quarter, both profiles and back, and in walk and sprint.
2. A side-by-side sheet per character (original | before | after) is reviewed by the owner.
3. `bun run build:avatar --check`, `bun run bake:portraits --check`, `bun run check` and `bun run test:e2e` pass with no weakened thresholds.
