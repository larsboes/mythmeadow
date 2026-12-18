# Art pass: Jun, Ren and Rowan

The fitted looks use tailored country clothes and original faces. Keep the designs suitable for all ages. Use the country gentleman as an archetype, not a likeness. Compare them with the [illustrated cast](../../art/characters/archive/illustrated/README.md) at equal height. Match Signature, Chic and Légère to their own sheets. Extra Studio outfits use the Signature drawing as a character reference only.

## Current state

The [short cuts](../../scripts/character/short_hair.py) sweep from a curved part into the temples and nape. Each lock starts inside the scalp or another lock. The [export checks](../../scripts/character/check_portrait.py) test that the hair forms one connected mass and follows the head. [Stubble](../../scripts/character/portrait.py) follows the jaw, sideburns and upper lip.

- [Jun](../../scripts/character/scout.py) has an athletic build and a raised crest over a sage bandana. His wrap has a piped edge and brass snaps. His stubble is lighter than Rowan’s.
- [Ren](../../scripts/character/apprentice.py) has the leanest build, a low side part, an open smile and a clean shave. Raised knit cables show between the fronts of his cropped jacket.
- [Rowan](../../scripts/character/keeper.py) has the broadest build and a short brushed crop. The hair clears his forehead under the straw hat. The bare crown sits on a fuller scalp than the hat crown, so no skin shows at the top of the head. A stitched leather tab fastens the bib pocket.

Every recipe for Jun, Ren and Rowan opts into `field_detail`, as with `polished_detail`, so each wearer's recipes share one shape. The [generator](../../scripts/character/generate.py) applies the finish only to the scout, apprentice and keeper patterns and ignores the flag on other cuts. A man who borrows one of those patterns gets the same finish. The tweed follows the existing seams and folds. The [trousers](../../scripts/character/trail.py) carry paired seams and a diagonal fold across each thigh. Shared cuts keep the wearer’s face and hair. Changes to shared generators must reproduce the women’s exports byte for byte.

Use the [figure settings](../avatar-pipeline.md#review-generated-mira) before adding body geometry to a garment. `masculine_face` shapes the brow, nose bridge, jaw and chin. `build`, `chest` and `seat` shape the athletic taper and fill the clothes. The outer sleeve and forearm follow `build`. Use `trunk_width` to change the lower ribs and waist without scaling the arms. The Wayfarer strap drops around a wider hip to clear the forearm. Keep the [shoulder and elbow pivots](https://github.com/larsboes/mythmeadow/issues/38) fixed. Widen the outer sleeve rather than moving the arm away from its pivot.

## Visual review

Follow the [art checks](../checks/avatar-creature-art.md) for [hair and stubble](https://github.com/larsboes/mythmeadow/issues/39) and [clothing](https://github.com/larsboes/mythmeadow/issues/40). Run `bun run review:cast jun ren rowan`. Inspect the front, three-quarter view, both profiles and back. Check hair roots, shoulder seams and cuffs during walk and sprint. Try the Brushed quiff and full hair volume under the brim. Compare the [Chic, Légère and North Ridge cuts](../../scripts/character/menswear.py) with the Signature looks. Check the scarf, straight trouser cuffs and boot tops. On North Ridge, check the pocket flaps, brass snaps and corduroy collar.

Keep visual approval separate from [motion clearance](../avatar-pipeline.md#diagnose-a-fit-failure). Both sleeve caps must stay attached throughout each stride. Present one sheet per character for maintainer review: illustrated original, previous fit and proposed fit. Require `bun run build:avatar --check`, `bun run bake:portraits --check`, `bun run check` and `bun run test:e2e` to pass without relaxing thresholds.

Compare the [same coat on all three wearers](https://github.com/larsboes/mythmeadow/issues/75) to isolate the build from the garment. Inspect Ren’s nape and Rowan’s bare crown from behind at close range. The scalp must cover the skin between locks.
