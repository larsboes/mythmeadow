import { Ferry, ferrySites } from "../../../domain/ferry-quest";
import {
    CROP_TILE, FORAGE_SPOTS, GARDEN_PLOTS, TOWN_BUILDINGS, type Tile, Zone,
} from "../../../domain/map";
import { species } from "../../../domain/progression";
import { distance, DRY_BED, FARM_CHANNEL, Form, IONA, OFFERING_STONE, REED_BANK, SLUICE, Stage } from "../../../domain/story";
import { shopTile } from "../../../domain/valley-map";
import { willowHouseAtNight } from "./willow-buildings";
import { drawCreature, wildSprite } from "../creature-view";
import { rillkinBank } from "./farm-details";
import { villagerActor } from "./npc-actor";
import { ellipse, shape, tileCenter, type DistrictDraw, type SceneState } from "./projection";
import { paintCrop, paintDecorItem, paintForageSpot, paintGardenPlot } from "./props";
import { paintTownBuilding } from "./terrain";

const decorKeys = [{}, {}, {}, {}] as const;
let wildShadow: HTMLCanvasElement | undefined;

function wildShadowSprite() {
    if (!wildShadow) {
        wildShadow = document.createElement("canvas");
        wildShadow.width = 38;
        wildShadow.height = 16;
        ellipse(wildShadow.getContext("2d")!, 19, 8, 18, 7, "#405d485e");
    }
    return wildShadow;
}

export function paintDistrictActors(state: SceneState, now: number, drawables: DistrictDraw[]) {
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
            drawables.push(villagerActor(state, shopTile(i, state.market, phase)!, role, now));
        }
    }
    if (zone === Zone.LanternReach || zone === Zone.Mistwood) {
        const atLanding = zone === Zone.LanternReach;
        const resident = atLanding ? ferrySites.nessa : ferrySites.alder;
        drawables.push(villagerActor(state, resident.tile, atLanding ? "nessa" : "alder", now));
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
        drawables.push({ depth: spot.tile[0] + spot.tile[1] + .7, tile: spot.tile, rasterSize: 40, paint: () => paintForageSpot(state, spot, index, now) });
    });
    for (const [index, creature] of species.entries()) {
        if (creature.zone !== zone) continue;
        const t = now / 1700 + index * 1.9;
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
                ellipse(context, cx, cy + 2, 13, 5, "#405d485e");
                drawCreature(context, state.sprites, form, cx, cy, bob);
            },
            atlasPaint: (atlas) => {
                const shadow = wildShadowSprite();
                atlas.add(shadow, [cx - 19, cy - 6, shadow.width, 0, 0, shadow.height]);
                drawCreature(state.context, state.sprites, form, cx, cy, bob,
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
        drawables.push({
            depth: 4.5, tile, elevation: 110, rasterSize: 56,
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
        drawables.push(villagerActor(state, IONA, "iona", now));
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
                    drawCreature(context, state.sprites, form, cx + offset, cy, bob);
                    if (form === Form.Rillkin && influence) {
                        if (influence & 1) ellipse(context, cx + offset - 6, cy - 45 - bob, 3, 8, "#a4b96a", -.35);
                        if (influence & 2) ellipse(context, cx + offset + 5, cy - 44 - bob, 4, 7, "#b3dfdf", .35);
                    }
                },
            });
        }
    }
}
