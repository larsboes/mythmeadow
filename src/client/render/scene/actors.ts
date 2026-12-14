import { Ferry, ferrySites } from "../../../domain/ferry-quest";
import { felledIn } from "../../../domain/grove";
import {
    CROP_TILE, FORAGE_SPOTS, GARDEN_PLOTS, regions, TOWN_BUILDINGS, type Tile, Zone,
} from "../../../domain/map";
import { PICKUPS } from "../../../domain/pickups";
import { activeWildSpawns } from "../../../domain/progression";
import { distance, DRY_BED, FARM_CHANNEL, Form, IONA, OFFERING_STONE, REED_BANK, SLUICE, Stage } from "../../../domain/story";
import { shopTile } from "../../../domain/valley-map";
import { willowHouseAtNight } from "./willow-buildings";
import { drawCreature, wildSprite } from "../creature-view";
import { rillkinBank } from "./farm-details";
import { villagerActor } from "./npc-actor";
import { ellipse, groundHeight, tileCenter, type DistrictDraw, type SceneState } from "./projection";
import { paintCrop, paintDecorItem, paintForageSpot, paintGardenPlot } from "./props";
import { forageSprite, pickupSprite, smokePuffSprite, wildShadowSprite } from "./actor-sprites";
import { paintTownBuilding } from "./terrain";

const decorKeys = [{}, {}, {}, {}] as const;

export function paintDistrictActors(state: SceneState, now: number, drawables: DistrictDraw[], hiRes = false) {
    const { zone } = state;
    if (zone === Zone.Farm) {
        state.garden.forEach((value, idx) => {
            const tile = GARDEN_PLOTS[idx]!;
            drawables.push({
                depth: tile[0] + tile[1] + .6, tile, rasterSize: 56,
                atlasCache: !value || value % 10 < 3 ? { key: tile, revision: () => value } : undefined,
                paint: () => paintGardenPlot(state, idx, value, now),
            });
        });
        state.decor.forEach((encoded, index) => {
            if (!encoded) return;
            const tx = Math.floor((encoded % 100) / 10);
            const tz = encoded % 10;
            const key = decorKeys[index];
            drawables.push({
                depth: tx + tz + .8, tile: [tx, tz], rasterSize: 72,
                atlasCache: key && encoded >= 200 ? { key, revision: () => encoded } : undefined,
                paint: () => paintDecorItem(state, encoded, now),
            });
        });
    }
    for (const b of TOWN_BUILDINGS) {
        if (b.zone !== Zone.Willowbank && b.zone === zone && state.town[b.id]) {
            const lit = state.timeMode === "dusk" || state.timeMode === "starlight" || state.timeMode === "golden";
            drawables.push({
                depth: b.tile[0] + b.tile[1] + .9, tile: b.tile,
                atlasCache: { key: b, revision: () => Number(lit) },
                paint: () => paintTownBuilding(state, b),
            });
        }
    }
    if (zone === Zone.Willowbank) {
        const phase = willowHouseAtNight(state) ? 2 : 0;
        for (const [i, role] of (["ellis", "vera"] as const).entries()) {
            drawables.push(villagerActor(state, shopTile(i, state.market, phase)!, role, now, hiRes));
        }
        if (state.town.cottage) {
            drawables.push(villagerActor(state, [26, 12], "nessa", now, hiRes));
        }
    }
    if (zone === Zone.LanternReach || zone === Zone.Mistwood) {
        const atLanding = zone === Zone.LanternReach;
        const resident = atLanding ? ferrySites.nessa : ferrySites.alder;
        drawables.push(villagerActor(state, resident.tile, atLanding ? "nessa" : "alder", now, hiRes));
        if (atLanding && state.ferry === Ferry.Search) {
            const [x, y] = tileCenter(state, ferrySites.lens.tile);
            drawables.push({
                depth: ferrySites.lens.tile[0] + ferrySites.lens.tile[1] + .5, tile: ferrySites.lens.tile,
                paint: () => {
                    const { context } = state;
                    ellipse(context, x, y, 9, 4, "#26483e70");
                    ellipse(context, x, y - 3, 6, 4, "#c7884b");
                    ellipse(context, x, y - 4, 4, 2, "#cef3df");
                },
            });
        }
    }
    FORAGE_SPOTS.forEach((spot, index) => {
        if (spot.zone !== zone || (state.collectedForage & (1 << index)) || ("rainOnly" in spot && state.weatherMode !== "rain")) return;
        const wake = "gate" in spot && spot.gate === "wake";
        const [fx, fy] = tileCenter(state, spot.tile, groundHeight(zone, spot.tile[0], spot.tile[1]));
        const bob = state.motion.matches ? 0 : Math.sin(now / 580 + index) * 1.3;
        drawables.push({
            depth: spot.tile[0] + spot.tile[1] + .7, tile: spot.tile, rasterSize: 40,
            atlasPaint: wake ? undefined : (atlas) => {
                const { image, width, height } = forageSprite(index % 2);
                atlas.add(image, [fx - 14, fy - 17 - bob, width, 0, 0, height]);
            },
            paint: () => paintForageSpot(state, spot, index, now),
        });
    });
    // Overworld finds tucked in tall grass: glowing dew-lanterns (charms) & woven explorer satchels (seeds/wood/crowns).
    PICKUPS.forEach((pickup, index) => {
        if (pickup.zone !== zone || (state.pickups & (1 << index))) return;
        const [wx, wy] = tileCenter(state, pickup.tile, groundHeight(zone, ...pickup.tile));
        const bob = state.motion.matches ? 0 : Math.sin(now / 520 + index) * 1.4;
        drawables.push({
            depth: pickup.tile[0] + pickup.tile[1] + .72,
            tile: pickup.tile,
            rasterSize: 48,
            atlasPaint: (atlas) => {
                const { image, width, height } = pickupSprite(pickup.reward.kind);
                atlas.add(image, [wx - 18, wy - 24 - bob, width, 0, 0, height]);
            },
            paint: () => {
                const { context } = state;
                const [px, py] = tileCenter(state, pickup.tile);
                const bob = state.motion.matches ? 0 : Math.sin(now / 520 + index) * 1.4;
                const pulse = state.motion.matches ? 0.6 : 0.4 + 0.4 * Math.sin(now / 360 + index);
                // Tall-grass nest tucking the find into the wild meadow
                ellipse(context, px, py + 2.5, 13, 5, "#25402b68");
                for (const [dx, h, color] of [[-9, 10, "#436e45"], [-5, 13, "#58894e"], [5, 12, "#4b7847"], [9, 9, "#699857"]] as const) {
                    context.beginPath();
                    context.moveTo(px + dx - 1.5, py + 2);
                    context.lineTo(px + dx + (dx < 0 ? -2.2 : 2.2), py - h);
                    context.lineTo(px + dx + 1.5, py + 2);
                    context.fillStyle = color;
                    context.fill();
                }
                if (pickup.reward.kind === "charm") {
                    // Glowing glass dew-lantern jar
                    ellipse(context, px, py - 6 - bob, 12, 9, `rgba(186, 240, 214, ${pulse * 0.48})`);
                    context.fillStyle = "#5c4a35";
                    context.beginPath();
                    context.roundRect(px - 5, py - 12 - bob, 10, 10, 3);
                    context.fill();
                    context.fillStyle = "#bfead9";
                    context.beginPath();
                    context.roundRect(px - 4, py - 10.5 - bob, 8, 7.5, 2.2);
                    context.fill();
                    ellipse(context, px, py - 7 - bob, 2.8, 2.8, "#fff6c4");
                    ellipse(context, px, py - 12.2 - bob, 5.2, 2, "#b58b4c");
                } else {
                    // Woven leather & canvas explorer satchel
                    const strap = pickup.reward.kind === "seed" ? "#6c9653"
                        : pickup.reward.kind === "crowns" ? "#d6a444" : "#8c5f3c";
                    context.fillStyle = "#8a6845";
                    context.beginPath();
                    context.roundRect(px - 7, py - 9 - bob, 14, 9.5, 3);
                    context.fill();
                    context.fillStyle = "#b58e5e";
                    context.beginPath();
                    context.roundRect(px - 6.5, py - 9.5 - bob, 13, 4.8, 2.5);
                    context.fill();
                    context.fillStyle = strap;
                    context.fillRect(px - 1.6, py - 6.8 - bob, 3.2, 4.5);
                    ellipse(context, px, py - 5 - bob, 1.4, 1.2, "#f3d88b");
                }
                // Front grass blades partially concealing the base + subtle discovery sparkle
                for (const [dx, h, color] of [[-6, 7, "#5e8f53"], [0, 6, "#74a35c"], [6, 7.5, "#507e4a"]] as const) {
                    context.beginPath();
                    context.moveTo(px + dx - 1.3, py + 3.5);
                    context.lineTo(px + dx + (dx < 0 ? -1.4 : 1.4), py + 3.5 - h);
                    context.lineTo(px + dx + 1.3, py + 3.5);
                    context.fillStyle = color;
                    context.fill();
                }
                ellipse(context, px + 4.5, py - 13 - bob, 2.1 * (0.7 + pulse * 0.5), 2.1 * (0.7 + pulse * 0.5), `rgba(255, 246, 198, ${0.45 + pulse * 0.5})`);
            },
        });
    });
    // Freshly felled tree stumps (regrow after REGROW_SECONDS)
    for (const index of felledIn(state.felled, zone)) {
        const tree = regions[zone]?.trees[index];
        if (!tree) continue;
        const tile: Tile = [tree[0], tree[1]];
        drawables.push({
            depth: tree[0] + tree[1] + .68,
            tile,
            rasterSize: 40,
            atlasCache: { key: tree, revision: () => 0 },
            paint: () => {
                const { context } = state;
                const [sx, sy] = tileCenter(state, tile);
                ellipse(context, sx, sy + 2, 11, 4.5, "#2b423255");
                ellipse(context, sx, sy - 2, 8.5, 5, "#6b4a33");
                ellipse(context, sx, sy - 4.5, 7.6, 3.8, "#d4b483");
                ellipse(context, sx, sy - 4.5, 4.4, 2.1, "#b89362");
            },
        });
    }
    for (const [spawnIdx, creature] of activeWildSpawns(zone, state.weatherMode, state.timeMode).entries()) {
        const index = creature.speciesIndex;
        const t = now / 1700 + index * 1.9 + spawnIdx * 0.7;
        const wanderX = state.motion.matches ? 0 : Math.sin(t) * .22;
        const wanderZ = state.motion.matches ? 0 : Math.sin(t * 2) * .14;
        const tile: Tile = [creature.tile[0] + wanderX, creature.tile[1] + wanderZ];
        const [cx, cy] = tileCenter(state, tile);
        const step = state.motion.matches ? 0 : Math.abs(Math.sin(t * 3.5)) * 2.2;
        const bob = (state.motion.matches ? 0 : Math.sin(now / 490 + index) * 1.6) + step;
        const form = wildSprite(index);
        drawables.push({
            depth: tile[0] + tile[1] + 1, tile,
            paint: () => {
                const { context } = state;
                // Tall-grass habitat tuft rustling gently around the wild creature's feet
                const sway = state.motion.matches ? 0 : Math.sin(now / 260 + index * 1.7) * 2.4;
                ellipse(context, cx, cy + 2.5, 16, 6, "#2c4c3468");
                for (const [dx, h, color] of [[-12, 11, "#416c44"], [-6, 14, "#56874d"], [6, 13, "#4c7b48"], [12, 10, "#699857"]] as const) {
                    context.beginPath();
                    context.moveTo(cx + dx - 1.6, cy + 3);
                    context.lineTo(cx + dx + sway * (dx < 0 ? -0.6 : 0.6), cy + 3 - h);
                    context.lineTo(cx + dx + 1.6, cy + 3);
                    context.fillStyle = color;
                    context.fill();
                }
                drawCreature(context, form, cx, cy, bob);
            },
            atlasPaint: (atlas) => {
                const shadow = wildShadowSprite();
                atlas.add(shadow, [cx - 19, cy - 6, shadow.width, 0, 0, shadow.height]);
                drawCreature(state.context, form, cx, cy, bob,
                    (sprite, left, top, size) => atlas.add(sprite, [left, top, size, 0, 0, size]));
            },
        });
    }
    if (zone === Zone.Farm && state.view !== "harvested") {
        drawables.push({ depth: CROP_TILE[0] + CROP_TILE[1] + 1, tile: CROP_TILE, rasterSize: 88, paint: () => paintCrop(state, now) });
    }
    if (zone === Zone.Farm && !state.motion.matches && !state.reducedEffects) {
        const tile = [2.46, 1.73] as const;
        const [cx, cy] = tileCenter(state, tile);
        const [wx, wy] = tileCenter(state, tile, groundHeight(zone, ...tile));
        drawables.push({
            depth: 4.5, tile, elevation: 110, rasterSize: 56,
            atlasPaint: (atlas) => {
                const sprite = smokePuffSprite();
                for (let p = 0; p < 3; p++) {
                    const phase = ((now / 2600 + p * 0.33) % 1);
                    const puffX = wx + Math.sin(phase * Math.PI * 2 + p) * 4 + phase * 5;
                    const puffY = wy - 110 - phase * 26;
                    const w = (4 + phase * 4.5) * 2.2, h = (3 + phase * 3) * 2.4;
                    atlas.add(sprite, [puffX - w / 2, puffY - h / 2, w, 0, 0, h], (1 - phase) * .35);
                }
            },
            paint: () => {
                const { context } = state;
                for (let p = 0; p < 3; p++) {
                    const phase = ((now / 2600 + p * 0.33) % 1);
                    const puffX = cx + Math.sin(phase * Math.PI * 2 + p) * 4 + phase * 5;
                    const puffY = cy - 110 - phase * 26;
                    const alpha = Math.round((1 - phase) * 90).toString(16).padStart(2, "0");
                    ellipse(context, puffX, puffY, 4 + phase * 4.5, 3 + phase * 3, `#f4efe2${alpha}`);
                }
            },
        });
    }
    if (state.story && zone === Zone.Farm) {
        const { story } = state;
        drawables.push(villagerActor(state, IONA, "iona", now, hiRes));
        if (story.stage >= Stage.Offering) {
            const skittish = story.stage < Stage.Sluice && Array.from(state.avatars.values()).some(
                (track) => distance(track.x, track.z, OFFERING_STONE) <= 1,
            );
            const bank = rillkinBank(story);
            const home = story.stage < Stage.Sluice ? (skittish ? SLUICE : OFFERING_STONE) :
                story.stage < Stage.Dusk ? SLUICE :
                story.form === Form.Reedwake ? REED_BANK :
                story.stage === Stage.Complete ? DRY_BED : bank ?? FARM_CHANNEL;
            const [cx, cy] = tileCenter(state, home);
            const still = state.motion.matches;
            const sniff = bank ? (still ? .5 : Math.pow((1 + Math.sin(now / 490)) / 2, 3)) : 0;
            const bob = still ? 0 : Math.sin(now / 430) * 2.2 - sniff * 4;
            const offset = bank ? 12 - sniff * 5 : 10;
            const form = story.form;
            const influence = story.experience;
            drawables.push({
                depth: home[0] + home[1] + 1, tile: home, rasterSize: form === Form.Rillkin ? 88 : 112,
                paint: () => {
                    const { context } = state;
                    if (bank) ellipse(context, cx - 9, cy + 3, 5 + sniff * 4, 1.2, "#cce9d2a6", -.2);
                    ellipse(context, cx + offset, cy + 2, 16, 5, "#35524f65");
                    drawCreature(context, form, cx + offset, cy, bob);
                    if (form === Form.Rillkin && influence) {
                        if (influence & 1) ellipse(context, cx + offset - 6, cy - 45 - bob, 3, 8, "#a4b96a", -.35);
                        if (influence & 2) ellipse(context, cx + offset + 5, cy - 44 - bob, 4, 7, "#b3dfdf", .35);
                    }
                },
            });
        }
    }
}
