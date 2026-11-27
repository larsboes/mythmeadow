import { Ferry, ferryCrossings } from "../../../domain/ferry-quest";
import {
    CROP_TILE, FARM_GATE, FORAGE_SPOTS, GARDEN_PLOTS, MISTWOOD_ENTRY, REACH_ENTRY,
    REACH_EXIT, SEEDS, TRAIL_CROSSING, TRAIL_GATE, type Tile, WILLOW_EXIT, Zone,
} from "../../../domain/map";
import { Channel, CROSSING, DRY_BED, Form, OFFERING_STONE, REED_BANK, SLUICE, Stage, TRACKS } from "../../../domain/story";
import { Market, type ValleyTime } from "../../../domain/valley-events";
import { ridgeFarm, ridgeMistwood } from "../../../domain/valley-map";
import { nightStalls } from "../../../domain/willowbank";
import { paintFarmPathLight, paintFedBank, paintSluiceLantern, farmLight } from "./farm-details";
import { diamond, ellipse, HEIGHT, LIGHT_TRANSITION_MS, projectTile, projectWorld, tileCenter, WIDTH, type MarkSink, type SceneState } from "./projection";

const [cropX, cropY] = projectWorld(CROP_TILE[0] + 0.5, CROP_TILE[1] + 0.5);

export function paintSign(state: SceneState, tile: Tile, label: string) {
    const { context } = state;
    const [x, y] = tileCenter(state, tile);
    context.fillStyle = "#614e36";
    context.fillRect(x - 2, y - 21, 4, 23);
    context.fillStyle = "#d9bf82";
    context.beginPath();
    context.roundRect(x - 37, y - 29, 74, 16, 4);
    context.fill();
    context.fillStyle = "#453727";
    context.font = "bold 10px system-ui";
    context.textAlign = "center";
    context.fillText(label, x, y - 18);
}

export function paintCrop(state: SceneState, now: number) {
    const { context } = state;
    const sway = state.motion.matches ? 0 : Math.sin(now / 540) * 3;
    ellipse(context, cropX, cropY + 1, 12, 5, "#513f2d80");
    context.beginPath();
    context.moveTo(cropX, cropY);
    context.quadraticCurveTo(cropX - 1, cropY - 13, cropX + sway, cropY - 32);
    context.strokeStyle = "#486f46";
    context.lineWidth = 4;
    context.stroke();
    ellipse(context, cropX - 7, cropY - 16, 9, 4, "#689a56", 0.48);
    ellipse(context, cropX + 7, cropY - 20, 8, 4, "#87aa57", -0.52);
    ellipse(context, cropX + sway, cropY - 33, 10, 11, "#dda34f");
    ellipse(context, cropX + sway - 3, cropY - 36, 4, 5, "#f3cf76");
    if (state.view === "ready" && state.canReachCrop) {
        const markerY = cropY - 57 + sway * 0.8;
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
        ellipse(context, x, y + 1, 11, 4.5, "#6b503844");
        return;
    }
    const sway = state.motion.matches ? 0 : Math.sin(now / 520 + idx) * 2.2;
    ellipse(context, x, y + 1, 12, 5, stage >= 3 ? "#49372588" : "#5a443066");
    if (stage < 3) {
        ellipse(context, x - 3, y - 4, 4, 3, "#6d9c56", .3);
        ellipse(context, x + 3, y - 5, 4, 3, "#83ad5b", -.3);
        return;
    }
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + sway * .5, y - 16, x + sway, y - 28);
    context.strokeStyle = "#5c8c4d";
    context.lineWidth = 2.6;
    context.stroke();
    ellipse(context, x - 6, y - 13, 7, 3.5, "#689a56", .45);
    ellipse(context, x + 6, y - 16, 7, 3.5, "#87aa57", -.45);
    ellipse(context, x + sway, y - 27, 8.5, 9, seed.color);
    ellipse(context, x + sway - 2.5, y - 29.5, 3.5, 4, seed.tip);
}

export function paintForageSpot(state: SceneState, spot: (typeof FORAGE_SPOTS)[number], index: number, now: number) {
    const { context } = state;
    const [x, y] = tileCenter(state, spot.tile);
    const bob = state.motion.matches ? 0 : Math.sin(now / 580 + index) * 1.5;
    ellipse(context, x, y + 1, 11, 4.5, "#2d493560");
    ellipse(context, x, y - 6 - bob, 10, 7, "#fff2c226");
    ellipse(context, x, y - 6 - bob, 7.5, 5.5, index % 2 ? "#6aa175" : "#d69458");
    ellipse(context, x - 2, y - 8.5 - bob, 3.2, 2.1, "#fff2c2");
    ellipse(context, x + 3, y - 5.5 - bob, 2, 1.5, "#f0d494");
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

export function paintDistrictLighting(state: SceneState, now: number, emit: MarkSink) {
    const { zone } = state;
    const lake: Tile[] = zone === Zone.Farm ? [[8, 5], [8, 7], [8, 10]]
        : zone === Zone.Willowbank ? [[7, 2], [7, 8], [8, 10]]
        : zone === Zone.LanternReach ? [[5, 9], [11, 9], [11, 14]]
        : [[2, 5], [12, 7]];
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
    if (zone === Zone.Farm) paintFarmPathLight(state, emit);
    else if (state.timeMode === "dusk" || state.timeMode === "starlight") {
        const lights: readonly Tile[] = zone === Zone.Willowbank ? (state.market === Market.Open ? nightStalls : [])
            : zone === Zone.LanternReach ? [[6, 5], [8, 7], [10, 10], [12, 10]] : [[7, 7]];
        for (const tile of lights) emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            ellipse(state.context, x, y, 22, 9, "#ffe49c34");
            ellipse(state.context, x, y, 12, 5, "#ffda8755");
        }, `light:${tile.join(",")}`);
    }
}

function ferrySignal(state: SceneState, tile: Tile, label: string) {
    paintSign(state, tile, label);
    const [x, y] = tileCenter(state, tile);
    ellipse(state.context, x, y - 32, 11, 10, "#ecc15044");
    ellipse(state.context, x, y - 32, 3, 5, "#ffed9c");
}

export function paintDistrictSigns(state: SceneState, emit: MarkSink) {
    const { zone, ferry, market, story } = state;
    const sign = (tile: Tile, label: string) =>
        emit(tile, () => paintSign(state, tile, label), `sign:${label}`);
    const signal = (tile: Tile, label: string) =>
        emit(tile, () => ferrySignal(state, tile, label), `signal:${label}`);
    if (zone === Zone.Farm) {
        paintStoryScenery(state, emit);
        sign([FARM_GATE[0] - 1, FARM_GATE[1]], "Willowbank ↓");
        sign([9, 2], "Orchard →");
        if (market === Market.Open) sign(ridgeFarm, "Mistwood ridge →");
    } else if (zone === Zone.Willowbank) {
        sign(TRAIL_GATE, "↑ Farm");
        sign(WILLOW_EXIT, "Lantern Reach ↓");
        if (ferry === Ferry.Ridge) signal(ferryCrossings.ridge.from, "← Mistwood ridge");
        if (story?.stage === Stage.Complete && story.form === Form.Reedwake)
            sign(TRAIL_CROSSING, "Reed path →");
    } else if (zone === Zone.LanternReach) {
        sign(REACH_ENTRY, "↑ Willowbank");
        sign(REACH_EXIT, "Mistwood ↓");
        if (ferry === Ferry.Creek) signal(ferryCrossings.creek.from, "Ferry ↓");
    } else {
        sign(MISTWOOD_ENTRY, "↑ Lantern Reach");
        if (ferry === Ferry.Creek) signal(ferryCrossings.creek.to, "← Ferry");
        if (ferry === Ferry.Ridge) signal(ferryCrossings.ridge.to, "Willowbank →");
        if (market === Market.Open) sign(ridgeMistwood, "Home Farm →");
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
