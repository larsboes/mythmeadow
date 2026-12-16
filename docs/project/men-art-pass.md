# Art pass: Jun, Ren and Rowan

Local candidates await owner review. Open issues: [#38 shoulders](https://github.com/larsboes/mythmeadow/issues/38), [#39 hair and stubble](https://github.com/larsboes/mythmeadow/issues/39) and [#40 clothing detail](https://github.com/larsboes/mythmeadow/issues/40).

## Owner feedback · 2026-12-14

- More masculine faces: a defined jaw and chin, heavier brows, a straighter nose bridge and a confident expression. Humanlike and good-looking, not doll-like.
- A fit, athletic build that reads in the silhouette: broader shoulders, a tapered waist, a chest that fills the garment.
- More detailed hair: groomed, layered cuts with partings, texture and sheen. Light stubble or a short beard where it suits the character.
- No floating hair. Each lock roots in the scalp or the hair mass, standing and in motion.
- More detailed clothing: seams, folds, trims, buttons, and tweed, knit or leather texture.
- Style reference: a sharply dressed, fit gentleman in tailored country wear. Keep it suitable for an all-ages game.

## Current state

Jun, Ren and Rowan use `build` and `chest` instead of the women's `bust`. Each recipe uses `masculine_face` to shape the brow ridge, nose bridge, jaw and chin. Jun wears the bandana under a windblown crown. Ren keeps his side part and open smile. Rowan’s fringe fits under the brim. Jun has a lighter `stubble` setting than Rowan. The [figure settings](../avatar-pipeline.md#review-generated-mira) shape the outside of each sleeve without moving the joint. The [motion checks](../avatar-pipeline.md#diagnose-a-fit-failure) require both sleeve caps to touch the garment throughout each turn and stride.

The [Chic and Légère cuts](../../scripts/character/menswear.py) keep those faces and joints. On Rowan, the swept crown replaces the hair under his hat. Compare both coats and jackets with the [illustrated originals](../../art/characters/archive/illustrated/README.md). Check the scarf, the sleeves at the shoulder and the straight trouser cuffs. Jun’s Ridge Runner trousers tuck inside his laced boots.

For the [shared field jacket](../../scripts/character/menswear.py), choose **North Ridge**. Check the pocket flaps, brass snaps and corduroy collar as the model turns. Try **Hair → Brushed quiff**. The [salon](../../src/client/render/avatar/avatar-salon.ts) curves each lock over the crown so it keeps its thickness at the turn.

## Rules

- The men's recipes set `build`, `chest` and `seat`. Shape the body with these [figure settings](../avatar-pipeline.md#review-generated-mira) before you add body code to an outfit.
- Changes to shared generator files stay opt-in, so the women's exports still verify byte for byte with `bun run build:avatar --check`.
- Ask before you change joints or the rig, because they affect every character.
- Judge each look against `art/characters/archive/illustrated/` at equal height, not against the previous pass.

## Done when

1. `bun run review:cast jun ren rowan` shows the feedback above from front, three-quarter, both profiles and back, and in walk and sprint.
2. A side-by-side sheet per character (original | before | after) is reviewed by the owner.
3. `bun run build:avatar --check`, `bun run bake:portraits --check`, `bun run check` and `bun run test:e2e` pass with no weakened thresholds.
