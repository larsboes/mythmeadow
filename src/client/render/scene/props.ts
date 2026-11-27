import { Ferry, ferryCrossings } from "../../../domain/ferry-quest";
import { CROP_TILE, FORAGE_SPOTS, GARDEN_PLOTS, regions, SEEDS, Zone, type Tile } from "../../../domain/map";
import { Ground } from "../../../domain/terrain/ground";
import { Channel, CROSSING, DRY_BED, Form, OFFERING_STONE, REED_BANK, SLUICE, Stage, TRACKS } from "../../../domain/story";
import { Market, type ValleyTime } from "../../../domain/valley-events";
import { nightStalls } from "../../../domain/willowbank";
import { paintFarmPathLight, paintFedBank, paintSluiceLantern, farmLight } from "./farm-details";
import { diamond, ellipse, HEIGHT, LEVEL_HEIGHT, LIGHT_TRANSITION_MS, projectTile, projectWorld, tileCenter, WIDTH, type DistrictDraw, type MarkSink, type SceneState } from "./projection";

const [cropX, cropY] = projectWorld(CROP_TILE[0] + 0.5, CROP_TILE[1] + 0.5);

export function paintSign(state: SceneState, tile: Tile, label: string) {
    const { context } = state;
    const [x, y] = tileCenter(state, tile);
    ellipse(context, x + 1, y + 1, 7, 2.8, "#293d2d52");
    context.fillStyle = "#5c4731";
    context.fillRect(x - 2, y - 20, 4, 21);
    context.fillStyle = "#7b6043";
    context.fillRect(x - 2, y - 20, 1.5, 21);
    context.font = "600 9.5px system-ui";
    const width = Math.max(54, Math.ceil(context.measureText(label).width + 14));
    const left = x - width / 2, top = y - 30;
    context.fillStyle = "#4d3a27";
    context.beginPath();
    context.roundRect(left - 1, top - 1, width + 2, 16, 4);
    context.fill();
    context.fillStyle = "#dfca96";
    context.beginPath();
    context.roundRect(left, top, width, 14, 3.5);
    context.fill();
    context.fillStyle = "#f2e3b8";
    context.fillRect(left + 3, top + 1, width - 6, 1.5);
    context.fillStyle = "#3f3021";
    context.textAlign = "center";
    context.fillText(label, x, top + 10.5);
    context.textAlign = "start";
}

export function paintCrop(state: SceneState, now: number) {
    const { context } = state;
    const sway = state.motion.matches ? 0 : Math.sin(now / 540) * 2.6;
    ellipse(context, cropX, cropY + 1, 13, 5, "#4a392980");
    ellipse(context, cropX, cropY - 1, 8, 3.2, "#634934");
    // Curved tapered stem
    context.beginPath();
    context.moveTo(cropX - 1.5, cropY);
    context.quadraticCurveTo(cropX - 1.5 + sway * .35, cropY - 14, cropX + sway, cropY - 30);
    context.lineTo(cropX + 1.5 + sway, cropY - 30);
    context.quadraticCurveTo(cropX + 1.5 + sway * .35, cropY - 14, cropX + 1.8, cropY);
    context.closePath();
    context.fillStyle = "#4d7745";
    context.fill();
    // Layered storybook leaves
    for (const [lx, ly, rx, ry, rot, fill, tip] of [
        [-7.5, -13, 8.5, 3.6, .48, "#568349", "#7ea95b"],
        [7.5, -17, 8, 3.4, -.52, "#6a9650", "#9cc168"],
        [-5, -22, 6, 2.7, .35, "#74a154", "#a9cc70"],
    ] as const) {
        ellipse(context, cropX + lx + sway * .35, cropY + ly, rx, ry, fill, rot);
        ellipse(context, cropX + lx + sway * .35, cropY + ly - 1, rx * .65, ry * .45, tip, rot);
    }
    // Multi-petal golden bloom
    const bx = cropX + sway, by = cropY - 33;
    ellipse(context, bx, by + 1.5, 9.5, 8.5, "#8f5f3244");
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + sway * .02;
        ellipse(context, bx + Math.cos(a) * 5.2, by + Math.sin(a) * 4.5, 4.6, 3.8, i % 2 ? "#e8b458" : "#dfa34a", a);
    }
    ellipse(context, bx, by, 5.2, 4.8, "#f3cf76");
    ellipse(context, bx - 1.2, by - 1.2, 2.5, 2.2, "#fff2bd");
    if (state.view === "ready" && state.canReachCrop) {
        const markerY = cropY - 56 + sway * 0.8;
        const radius = state.hovered ? 9 : 6;
        ellipse(context, cropX, markerY, radius, radius, "#fff5ca");
        ellipse(context, cropX, markerY, 3, 3, "#ac7141");
    }
}

function paintStoryScenery(state: SceneState, emit: MarkSink) {
    const { story } = state;
    if (!story) return;
    const revision = story.stage * 16 + story.channel * 4 + story.form;
    const mark = (tile: Tile, label: string, draw: (context: CanvasRenderingContext2D) => void, variant = 0) =>
        emit(tile, () => draw(state.context), `story:${label}`, revision * 2 + variant);
    const morning = story.stage >= Stage.Morning;
    const clearing = story.channel === Channel.Clearing;
    const crossing = story.stage === Stage.Complete && story.form === Form.Reedwake;
    const watered = story.stage === Stage.Complete && story.form === Form.Rainmantle;
    paintFedBank(state, emit);
    if (morning && story.channel === Channel.Farm) {
        mark([4, 5], "delivery", (context) => {
            const [px, py] = tileCenter(state, [4, 5]);
            context.fillStyle = "#635239";
            context.fillRect(px - 2, py - 20, 4, 20);
            context.fillStyle = "#e9bd72";
            context.fillRect(px - 12, py - 26, 24, 10);
        });
    }
    if (crossing) {
        for (const t of [REED_BANK, CROSSING]) mark(t, `crossing:${t[0]}`, (context) => {
            diamond(context, state, t[0], t[1], "#9b8657", 0.10);
            const [px, py] = tileCenter(state, t);
            ellipse(context, px, py, 20, 3, "#cab377", -.35);
        });
    }
    if (watered) mark(DRY_BED, "dry-bed", (context) => {
        diamond(context, state, DRY_BED[0], DRY_BED[1], "#568887", 0.16);
        const [px, py] = tileCenter(state, DRY_BED);
        for (const offset of [-11, 0, 11]) ellipse(context, px + offset, py, 4, 7, "#abd17d", .3);
    });
    mark(OFFERING_STONE, "offering", (context) => {
        const [sx, sy] = projectTile(state, OFFERING_STONE[0] + .17, OFFERING_STONE[1] + .43);
        ellipse(context, sx, sy, 18, 10, "#627c71");
        ellipse(context, sx - 2, sy - 4, 15, 7, "#a3b6a1");
        if (story.stage === Stage.Waiting) ellipse(context, sx - 1, sy - 10, 6, 6, "#efb660");
    });
    mark(SLUICE, "sluice", (context) => {
        const [gx, gy] = tileCenter(state, SLUICE);
        ellipse(context, gx, gy, 19, 8, "#5e7561");
        context.fillStyle = "#584e40";
        context.fillRect(gx - 14, gy - 24, 5, 24);
        context.fillRect(gx + 9, gy - 24, 5, 24);
        context.fillStyle = "#6e6950";
        context.fillRect(gx - 9, gy - 12, 18, 11);
        context.fillStyle = "#a2845e";
        context.fillRect(gx - 9, gy - 12, 18, 2);
        context.fillStyle = "#987653";
        context.fillRect(gx - 15, gy - 23, 30, 5);
        paintSluiceLantern(state, gx + 11, gy - 23);
    }, Number(farmLight(state) === "lantern"));
    if (story.stage === Stage.Tracks || (morning && clearing)) {
        const tile = story.stage === Stage.Tracks ? TRACKS : REED_BANK;
        mark(tile, "tracks", (context) => {
            const [tx, ty] = tileCenter(state, tile);
            for (const [dx, dy] of [[-16, -8], [0, 0], [13, 8]]) {
                ellipse(context, tx + dx, ty + dy, 4, 2.5, "#466f69", .45);
            }
        });
    }
}

export function paintGardenPlot(state: SceneState, idx: number, value: number, now: number) {
    const tile = GARDEN_PLOTS[idx];
    if (!tile) return;
    const { context } = state;
    const [x, y] = tileCenter(state, tile);
    const stage = value % 10;
    const seed = SEEDS[Math.floor(value / 10) - 1];
    if (!value || !seed) {
        ellipse(context, x, y + 1, 10, 4, "#6b503844");
        ellipse(context, x - 3, y, 2.5, 1.4, "#84644766");
        ellipse(context, x + 3.5, y + .5, 2, 1.2, "#84644755");
        return;
    }
    const sway = state.motion.matches ? 0 : Math.sin(now / 520 + idx) * 2.0;
    ellipse(context, x, y + 1, 12, 4.8, stage >= 3 ? "#49372588" : "#5a443066");
    ellipse(context, x, y - .5, 6.5, 2.6, "#654b35");
    if (stage < 3) {
        const lift = stage === 2 ? 3.5 : 0;
        ellipse(context, x - 3.5, y - 4 - lift, 4.5, 2.4, "#5d8b4b", .38);
        ellipse(context, x + 3.5, y - 4.8 - lift, 4.5, 2.4, "#7ca959", -.38);
        ellipse(context, x + 3.2, y - 5.4 - lift, 2.4, 1.2, "#a3c972", -.38);
        return;
    }
    // Tapered stem
    context.beginPath();
    context.moveTo(x - 1.2, y);
    context.quadraticCurveTo(x - 1 + sway * .4, y - 14, x + sway, y - 25);
    context.lineTo(x + 1.4 + sway, y - 25);
    context.quadraticCurveTo(x + 1.4 + sway * .4, y - 14, x + 1.4, y);
    context.closePath();
    context.fillStyle = "#527e46";
    context.fill();
    // Layered foliage blades
    ellipse(context, x - 6.5 + sway * .3, y - 11, 7.2, 3.2, "#59894a", .45);
    ellipse(context, x - 6.2 + sway * .3, y - 12, 4.5, 1.6, "#83b05d", .45);
    ellipse(context, x + 6.5 + sway * .3, y - 14.5, 7, 3.1, "#6f9d52", -.45);
    ellipse(context, x + 6.2 + sway * .3, y - 15.5, 4.2, 1.5, "#9ec46e", -.45);
    // Multi-lobe fruit / blossom head
    const fx = x + sway, fy = y - 25.5;
    ellipse(context, fx - 2.6, fy + .8, 5.5, 6.2, seed.color, -.18);
    ellipse(context, fx + 2.6, fy + .8, 5.5, 6.2, seed.color, .18);
    ellipse(context, fx, fy - .8, 6.4, 6.8, seed.color);
    ellipse(context, fx - 1.8, fy - 2.8, 3.2, 3.4, seed.tip);
    ellipse(context, fx, fy + 4.8, 3.8, 1.6, "#4d7643");
}

export function paintForageSpot(state: SceneState, spot: (typeof FORAGE_SPOTS)[number], index: number, now: number) {
    const { context } = state;
    const [x, y] = tileCenter(state, spot.tile);
    const bob = state.motion.matches ? 0 : Math.sin(now / 580 + index) * 1.3;
    ellipse(context, x, y + 1, 11, 4.5, "#2d493560");
    // Leaf cluster base
    ellipse(context, x - 5.5, y - 1, 5.2, 2.3, "#4d774b", .35);
    ellipse(context, x + 5.5, y - 1, 5.2, 2.3, "#689259", -.35);
    // Botanical mushroom / herb cluster
    const cap = index % 2 ? "#6aa175" : "#d69458";
    const highlight = index % 2 ? "#a8d4a2" : "#f3c78a";
    context.fillStyle = "#efe5cc";
    context.fillRect(x - 2, y - 7 - bob, 4, 7);
    context.fillRect(x + 4, y - 5 - bob, 2.8, 5);
    ellipse(context, x, y - 8.5 - bob, 7.6, 4.6, cap);
    ellipse(context, x - 2, y - 10 - bob, 3.2, 1.8, highlight);
    ellipse(context, x + 5.4, y - 6 - bob, 4.5, 2.9, cap);
    ellipse(context, x + 4.6, y - 6.8 - bob, 1.8, 1.1, highlight);
}

export function paintDecorItem(state: SceneState, encoded: number, now: number) {
    if (!encoded) return;
    const { context } = state;
    const type = Math.floor(encoded / 100) - 1;
    const tx = Math.floor((encoded % 100) / 10);
    const tz = encoded % 10;
    const [x, y] = tileCenter(state, [tx, tz]);
    if (type === 0) {
        const pulse = state.motion.matches ? 0 : Math.sin(now / 420) * 2;
        ellipse(context, x, y + 1, 9, 4, "#25392c66");
        context.fillStyle = "#4d4339";
        context.fillRect(x - 2, y - 26, 4, 26);
        ellipse(context, x, y - 29, 10 + pulse * .4, 10 + pulse * .4, "#f7d57b40");
        ellipse(context, x, y - 29, 5, 6, "#f5cc6c");
    } else if (type === 1) {
        ellipse(context, x, y + 2, 16, 6, "#25392c55");
        context.fillStyle = "#7a5337";
        context.fillRect(x - 13, y - 10, 26, 5);
        context.fillRect(x - 12, y - 18, 24, 4);
        context.fillRect(x - 11, y - 16, 3, 14);
        context.fillRect(x + 8, y - 16, 3, 14);
    } else if (type === 2) {
        // The blooms come from the confirmed planter placement; no separate growth state is needed.
        for (const [dx, dy, color] of [[-15, 2, "#e2a2a7"], [13, 4, "#b9afd6"], [17, 0, "#e8c879"], [-19, 1, "#e0c58a"]] as const) {
            ellipse(context, x + dx, y + dy, 3.7, 1.6, "#5f7d55", -.23);
            ellipse(context, x + dx + .4, y + dy - 1.4, 1.6, 1.4, color);
        }
        ellipse(context, x, y + 1, 13, 5, "#25392c55");
        context.fillStyle = "#8a5a3f";
        context.fillRect(x - 10, y - 9, 20, 9);
        ellipse(context, x - 5, y - 12, 4, 4, "#e38ba2");
        ellipse(context, x + 5, y - 12, 4, 4, "#f1c76b");
        ellipse(context, x, y - 14, 4, 4, "#b8a2e3");
    } else {
        ellipse(context, x, y + 2, 18, 6, "#25392c55");
        context.strokeStyle = "#8e968c";
        context.lineWidth = 5;
        context.beginPath();
        context.arc(x, y - 4, 15, Math.PI, 0);
        context.stroke();
    }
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
        if (!state.motion.matches && !state.reducedEffects) emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            const glint = .35 + .35 * Math.sin(now / 620 + index * 2.1);
            ellipse(state.context, x + 5, y - 1, 5 * glint + 2, 1.1, "#eef8e688", .22);
        }, undefined, undefined, 24);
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

function ferrySignal(state: SceneState, tile: Tile, label: string) {
    paintSign(state, tile, label);
    const [x, y] = tileCenter(state, tile);
    ellipse(state.context, x, y - 32, 11, 10, "#ecc15044");
    ellipse(state.context, x, y - 32, 3, 5, "#ffed9c");
}

export function paintDistrictSigns(state: SceneState, emit: MarkSink, actors?: DistrictDraw[]) {
    const { zone, ferry } = state;
    const signal = (tile: Tile, label: string) => {
        if (actors) {
            actors.push({ depth: tile[0] + tile[1] + .65, tile, rasterSize: 96, paint: () => ferrySignal(state, tile, label) });
        } else {
            emit(tile, () => ferrySignal(state, tile, label), `signal:${label}`);
        }
    };
    if (zone === Zone.Farm) {
        paintStoryScenery(state, emit);
    } else if (zone === Zone.Willowbank) {
        if (ferry === Ferry.Ridge) signal(ferryCrossings.ridge.from, "ridge-from");
    } else if (zone === Zone.LanternReach) {
        if (ferry === Ferry.Creek) signal(ferryCrossings.creek.from, "creek-from");
    } else if (zone === Zone.Mistwood) {
        if (ferry === Ferry.Creek) signal(ferryCrossings.creek.to, "creek-to");
        if (ferry === Ferry.Ridge) signal(ferryCrossings.ridge.to, "ridge-to");
    }
}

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
