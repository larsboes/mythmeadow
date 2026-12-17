# Art pass: Mira, Kit, Mei and Linnea

Open defects in the women's hair, found on 2026-12-17 in a stills capture of all 14 cuts on each woman's Signature outfit. The [owner's direction](owner-decisions.md#character-art-direction--2026-12-13) sets the style. Clothes have not been reviewed yet.

## Rules that hold

- Every woman's loose cut reaches below the shoulder, even at minimum length. No woman gets a crop, short curls, a quiff or a French bob. The [salon test](../../src/tests/render/avatar-salon.test.ts) enforces both.
- A cut keeps its saved index. The [cut table](../../src/client/render/avatar/avatar-cuts.ts) gives each wearer a shape for that index.

## Open defects

| Defect | Owner | Next step |
| --- | --- | --- |
| Long back locks still end in thin points. | `salonFit` | Shape a blunt or layered hem. |
| The half-up ribbon floats behind the hair in profile. | `salonFit` | Attach it to the moving locks. |

## Crowns

Linnea’s [half-up fringe](../../scripts/character/linnea.py) rolls from an off-centre part over both temples. Keep the lower locks above the brows and the outer locks under the side sweep.

`dressCrown` gives each loose cut its own front since 2026-12-17. Curtain bangs frame the face from a centre part. Side-swept waves cross the forehead above the brow. Long sleek lies flat without a temple wisp. Below a brim, side hair covers the temple and turns back to the nape, so a ponytail or bun under Kit's cap no longer shows bare skin. The sweep is faint on Mira's darker hair.

## Coastal collar

The [Coastal knit](../../scripts/character/coastal.py) adds a folded layer above the shirt. `knit_front` guides Linnea’s tips and Kit’s curls over that layer. The [Coastal tests](../../src/tests/render/avatar-coastal.test.ts) check both shoulders.

## Salon light

Salon cuts scale their light by `lightScale` in `salonFit`. Authored hair bakes a shadow wash, and without the scale the same dye rendered about a quarter brighter on a salon cut. Kit's cuts looked orange next to her auburn curls.

## Kit's back curls

Kit's back lengths are two layers since 2026-12-17, also on Linnea's curly option for the Nordic outfits: a smooth under-layer and nine waves that turn together, so they nest and do not cross. The top layer sits clear of the under-layer. The earlier coils crossed each other and were pressed onto one plane behind the shoulders, which read as a tangle of flat ribbons. Her chin-length bob keeps the earlier curls. The hem still ends in separate points, and the owner has not reviewed the result in motion.

## Review a change

Follow the [art checks](../checks/avatar-creature-art.md). Compare front, three-quarter and back on at least two women before accepting a salon change. Rebake the chooser with `bun run bake:portraits` after any salon change, because the hair cards draw the same cuts.
