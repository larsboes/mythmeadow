import { regions, Zone, type Tile } from "../../../domain/map";
import { Stage } from "../../../domain/story";
import { Ground } from "../../../domain/terrain/ground";
import { Market, type ValleyTime } from "../../../domain/valley-events";
import { nightStalls } from "../../../domain/willowbank";
import { paintFarmPathLight } from "./farm-details";
import { ellipse, groundHeight, HEIGHT, LEVEL_HEIGHT, LIGHT_TRANSITION_MS, projectTile, tileCenter, WIDTH, type MarkSink, type SceneState } from "./projection";
import { bakeSceneSprite } from "./scenery";

let waterGlintSprite: HTMLCanvasElement | undefined;
function glintSprite() {
    return waterGlintSprite ??= bakeSceneSprite(16, 8, (ctx) => ellipse(ctx, 8, 4, 6.5, 1.4, "#eef8e6cc", .22));
}

/** Bright streaks sliding down each visible waterfall; the sheet itself is baked with the terrain. */
function paintFallShimmer(state: SceneState, now: number, emit: MarkSink) {
    for (const [index, { tile, toward: [dx, dz], drop }] of regions[state.zone]!.falls.entries()) {
        if (dx <= 0 && dz <= 0) continue;
        emit(tile, () => {
            const [x, z] = tile;
            const edge = dz ? [[x, z + 1], [x + 1, z + 1]] as const : [[x + 1, z], [x + 1, z + 1]] as const;
            const height = drop * LEVEL_HEIGHT;
            const { context } = state;
            context.lineCap = "round";
            for (let i = 0; i < 4; i++) {
                const u = .2 + ((i * .23 + index * .37) % .6);
                const [ax, ay] = projectTile(state, edge[0][0] + (edge[1][0] - edge[0][0]) * u, edge[0][1] + (edge[1][1] - edge[0][1]) * u);
                const travel = ((now / 9 + i * height / 4) % height);
                context.beginPath();
                context.moveTo(ax, ay + travel);
                context.lineTo(ax, ay + Math.min(height, travel + 6));
                context.strokeStyle = "#ffffffb8";
                context.lineWidth = 1.4;
                context.stroke();
            }
        }, undefined, undefined, 64);
    }
}

const stillWaterCache = new Map<number, readonly Tile[]>();

/** A few sheltered fresh-water tiles for lilies and glints, never on open sea beside sand. */
function stillWater(zone: number): readonly Tile[] {
    const cached = stillWaterCache.get(zone);
    if (cached) return cached;
    const { terrain, size, isWater } = regions[zone]!;
    const tiles: Tile[] = [];
    for (let z = 1; z < size - 1 && tiles.length < 4; z++) for (let x = 1; x < size - 1 && tiles.length < 4; x++) {
        if (!isWater(x, z) || (x * 7 + z * 13) % 9 !== 0) continue;
        const sea = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => terrain.kind(x + dx!, z + dz!) === Ground.Sand);
        if (!sea && x > 3) tiles.push([x, z]);
    }
    stillWaterCache.set(zone, tiles);
    return tiles;
}

/** Emit floor-level water and path lights into the district layers. */
export function paintDistrictLighting(state: SceneState, now: number, emit: MarkSink) {
    const { zone } = state;
    const lake: readonly Tile[] = zone === Zone.Farm ? [[8, 5], [8, 7], [8, 10]]
        : zone === Zone.Willowbank ? [[7, 2], [7, 8], [8, 10]]
        : zone === Zone.LanternReach ? [[5, 9], [11, 9], [11, 14]]
        : stillWater(zone);
    lake.forEach((tile, index) => {
        if (index % 2 === 0) emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            ellipse(state.context, x - 4, y + 1, 5.5, 2.6, "#558c59", .2);
            ellipse(state.context, x - 3, y + .5, 1.8, 1.3, "#f4d9df");
        }, `lily:${tile.join(",")}`, undefined, 24);
        if (!state.motion.matches && !state.reducedEffects) {
            const [gx, gy] = tileCenter(state, tile, groundHeight(zone, ...tile));
            const glint = .35 + .35 * Math.sin(now / 620 + index * 2.1);
            const scale = (5 * glint + 2) / 6.5;
            emit(tile, () => {
                const [x, y] = tileCenter(state, tile);
                ellipse(state.context, x + 5, y - 1, 5 * glint + 2, 1.1, "#eef8e688", .22);
            }, undefined, undefined, 24, (atlas) => {
                const sprite = glintSprite();
                const w = sprite.width * scale, h = sprite.height * scale;
                atlas.add(sprite, [gx + 5 - w / 2, gy - 1 - h / 2, w, 0, 0, h], .65);
            });
        }
    });
    if (state.weatherMode === "rain" && !state.motion.matches && !state.reducedEffects) lake.forEach((tile, index) => {
        emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            const size = 3 + ((now / 210 + index * 2.3) % 8);
            const { context } = state;
            context.strokeStyle = "#c8e8de99";
            context.lineWidth = 1;
            context.beginPath();
            context.ellipse(x, y, size, size * .4, 0, 0, Math.PI * 2);
            context.stroke();
        }, undefined, undefined, 32);
    });
    if (!state.motion.matches && !state.reducedEffects) paintFallShimmer(state, now, emit);
    if (zone === Zone.Farm) paintFarmPathLight(state, emit);
    else if (state.timeMode === "dusk" || state.timeMode === "starlight") {
        const lights: readonly Tile[] = zone === Zone.Willowbank
            ? [[6, 6], ...(state.market === Market.Open ? nightStalls : [])]
            : zone === Zone.LanternReach ? [[6, 5], [8, 7], [10, 10], [12, 10]] : [[7, 7]];
        for (const tile of lights) emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            ellipse(state.context, x, y, 24, 10, "#ffe49c38");
            ellipse(state.context, x, y, 13, 5.5, "#ffda875c");
        }, `light:${tile.join(",")}`);
    }
}

/** Paint time-of-day and weather effects in screen space. */
export function paintAtmosphere(state: SceneState, now: number) {
    const { context } = state;
    const farmStage = state.zone === Zone.Farm ? state.story?.stage : undefined;
    const chapterLight = state.retroMode ? undefined :
        farmStage === Stage.Dusk ? "dusk" : farmStage === Stage.Morning ? "day" : undefined;
    const overlays: Record<ValleyTime, string> = {
        day: state.retroMode && farmStage === Stage.Dusk ? "#29395532" : "",
        golden: "#f4a85224", dusk: "#29395542", starlight: "#121a306b",
    };
    const blend = state.motion.matches ? 1 : Math.max(0, Math.min(1, (now - state.timeChangedAt) / LIGHT_TRANSITION_MS));
    context.save();
    const paintTint = (time: ValleyTime, alpha: number) => {
        const tint = overlays[time];
        if (!tint || alpha === 0) return;
        context.globalAlpha = alpha;
        context.fillStyle = tint;
        context.fillRect(0, 0, WIDTH, HEIGHT);
    };
    if (chapterLight !== undefined) paintTint(chapterLight, 1);
    else {
        paintTint(state.previousTime, 1 - blend);
        paintTint(state.timeMode, blend);
    }
    context.restore();
    if (!state.motion.matches && state.weatherMode === "rain") {
        context.strokeStyle = "#c9e6f077";
        context.lineWidth = 1.4;
        for (let r = 0; r < (state.reducedEffects ? 14 : 38); r++) {
            const rx = ((r * 97 + now * 0.25) % WIDTH);
            const ry = ((r * 61 + now * 0.55) % HEIGHT);
            context.beginPath();
            context.moveTo(rx, ry);
            context.lineTo(rx - 5, ry + 14);
            context.stroke();
        }
    } else if (!state.motion.matches && state.weatherMode === "petals") {
        for (let p = 0; p < (state.reducedEffects ? 7 : 18); p++) {
            const px = ((p * 113 + now * 0.04 + Math.sin(now / 600 + p) * 20) % WIDTH);
            const py = ((p * 73 + now * 0.06) % HEIGHT);
            ellipse(context, px, py, 3.2, 2, "#f6c9d7cc", (now / 400 + p));
        }
    }
}
