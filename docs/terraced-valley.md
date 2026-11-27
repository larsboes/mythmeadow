# Terraced valley: authored terrain, seamless borders, and the cloud edge

Districts are now authored terrain grids with terrace levels. Players cross a border wherever the ground continues, climb cliffs only by stairs, and see a sea of cloud where the valley ends. Saves, the Shallot protocol, and the room's movement authority are unchanged: the room and the client share one domain step function.

## Shipped

1. **One terrain library.** [`src/domain/terrain/`](../src/domain/terrain/) holds the ground kinds and their traits (`ground.ts`), the ASCII grid parser and the climbing rule (`grid.ts`), and `defineRegion`, which grows scenery on a parsed grid (`region.ts`). Each district is one file in [`src/domain/regions/`](../src/domain/regions/) with its rows, optional level rows, origin, arrival, and scenery settings. This replaced eleven sets of hand-written path, water, bridge, and walkability predicates and the per-zone dispatch in `map.ts`, `valley-map.ts`, `retro.ts`, and `district-themes.ts`. The first slice kept every tile's walkability, every generated tree, and every near-water check identical.
2. **Seamless borders.** A step off a district edge enters the district that owns the next world tile ([`neighborTile`](../src/domain/valley-map.ts)). Only the four story routes (reed, ridge, and two ferries) remain as links. Thicket (`#`) and crag (`^`) walls shape each shared edge, with two or more gaps per long border. Briarwood Vale moved three tiles west, because it overlapped Willowbank by 3×16 world tiles.
3. **Terraces and stairs.** Tiles have a level from 0 to 4. A step keeps its level, or changes it by one when the lower tile is stairs (`canClimb`). Frostpeak Pass climbs four switchbacks to a snowfield. Suncrest Ridge has a crest and a high shelf toward Frostpeak. Highland Pines is a raised plateau, Orchard Uplands has terraced orchards, Clover Hollow has a raised rim, and Lantern Steps now stands on a terrace with its creek falling off the edge.
4. **Coast and lake.** Saltmarrow Coast (zone 11) lies west of Clover Hollow: downs, a south-facing sea cliff with stairs, a beach with tide pools, a jetty, and sea stacks. Whispering Fen is a lake crossed by two boardwalks. A new landmark and a new forage spot are appended to the existing bitmasks, so older saves still read.
5. **Terrace renderer.** [`terraces.ts`](../src/client/render/scene/terraces.ts) paints the ground once per level, lifted by `LEVEL_HEIGHT` and clipped to that level's columns, so the existing ground painters work on plateaus unchanged. It adds cliff faces, stairs, foot shadows, snow, and rims on drops the camera cannot see. Raised columns are cut back out of the baked canvas as sorted sprites, so a cliff hides a walker behind it in Canvas and GPU modes. Avatars, actors, marks, the camera, and click picking follow ground height.
6. **The end of the world.** [`world-edge.ts`](../src/client/render/scene/world-edge.ts) replaces the scrub verge. Exposed edges fade into cloud banks, edges facing the camera show an earthen underside, and water that reaches an edge runs on as sea. The backdrop is a sea of cloud for each time of day. Retro mode colors every ground kind and shades terraces.

## Design rule

The camera looks from the south-east, so only south and east cliff faces are visible. Put higher ground to the north or west of lower ground when the cliff itself should be seen. West and north drops get a rim line, not a face.

## Verification

`bun run check`: 74 passed. New tests cover the grid parser, the climbing rule, non-overlapping districts, reversible seam steps, more than three crossings on long borders, and a walking route from the farm to every landmark, forage spot, and creature with no story route unlocked. `bun run test:e2e`: 2 passed, after updating the map step to the region-node UI from the previous commit.

In headless Chrome with `?perf=1`, building a district on demand took 5–17 ms, and 84 ms for Frostpeak with five levels. Terrain warming normally builds a district before the player reaches it. Not measured on a physical device. GPU mode does not draw the backdrop; it clears to the day cloud color.
