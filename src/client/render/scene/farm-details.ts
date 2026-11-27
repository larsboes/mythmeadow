import { COTTAGE, type Tile } from "../../../domain/map";
import { addScenery, type TerrainLayer } from "./scenery";
import { Channel, FARM_CHANNEL, Form, REED_BANK, SLUICE, Stage, type StoryState } from "../../../domain/story";
import { farmFedBanks, scatterFarmEdges, type FarmDetail } from "./farm-scatter";
import { ellipse, projectTile, shape, tileCenter, type MarkSink, type SceneState } from "./projection";

const creekGlints = [[8, 3], [8, 4], [8, 5]] as const;

/** Returns the farm's local lighting, including the chapter's scripted evening. */
export function farmLight(state: Pick<SceneState, "timeMode" | "story">) {
    if (state.story?.stage === Stage.Morning) return "day";
    if (state.story?.stage === Stage.Dusk || state.timeMode === "dusk" || state.timeMode === "starlight") return "lantern";
    return state.timeMode === "golden" ? "golden" : "day";
}

function stone(context: CanvasRenderingContext2D, x: number, y: number, wet: boolean, scale: number) {
    shape(context, [[x - 5 * scale, y], [x - 3 * scale, y - 3 * scale], [x + 2 * scale, y - 4 * scale],
        [x + 5 * scale, y - scale], [x + 3 * scale, y + 2 * scale], [x - scale, y + 2 * scale]], wet ? "#4a6662" : "#9e8d70");
    ellipse(context, x, y - 2 * scale, 2.6 * scale, .65 * scale, wet ? "#b4d3be" : "#d4c299", -.15);
}

function tuft(context: CanvasRenderingContext2D, x: number, y: number, height: number, bright = false) {
    ellipse(context, x, y + 1, height * .42, 2, "#354e374a");
    for (const [lean, scale, color] of [[-0.55, .7, "#4b7047"], [.4, 1, "#6b8e4a"], [.7, .56, "#527545"]] as const) {
        const tip = height * scale;
        shape(context, [[x - 1.7, y], [x + lean * tip * .35, y - tip * .61],
            [x + lean * tip, y - tip], [x + 1.9, y]], bright ? "#a6c871" : color);
    }
}

function paintDetailAt(context: CanvasRenderingContext2D, x: number, y: number, detail: FarmDetail) {
    const { kind, size, variant } = detail;
    if (kind === "stone" || kind === "wet-stone") {
        const wet = kind === "wet-stone";
        stone(context, x, y, wet, size);
        if (variant) stone(context, x + 6, y - 2, wet, size * .6);
        return;
    }
    const shoot = kind === "shoot";
    if (variant || kind === "flower") tuft(context, x - 4, y, size * .76, shoot);
    tuft(context, x + 3, y + 1, size, shoot);
    if (kind === "flower") {
        const color = variant ? "#e5a3b2" : "#bba2d5";
        ellipse(context, x + 4, y - size * .72, 3, 2.3, color);
        ellipse(context, x - 3, y - size * .47, 2.5, 1.9, color);
        ellipse(context, x + 4, y - size * .72, .9, .8, "#f8dd9d");
    }
}

/** Bakes pebbles into the farm terrain and depth-sorts its scattered plants. */
export function addFarmEdgeDetails(state: SceneState, background: CanvasRenderingContext2D, layers: TerrainLayer[]) {
    for (const detail of scatterFarmEdges()) {
        if (detail.kind === "stone") {
            paintDetailAt(background, ...projectTile(state, ...detail.position), detail);
            continue;
        }
        addScenery(state, layers, detail.position, 16, 26, 17, 6,
            (ctx, x, y) => paintDetailAt(ctx, x, y, detail));
    }
}

function paintFreshTracks(state: SceneState) {
    const { context } = state;
    for (const [dx, dz] of [[.18, .65], [.27, .46], [.37, .34]] as const) {
        const [x, y] = projectTile(state, REED_BANK[0] + dx, REED_BANK[1] + dz);
        ellipse(context, x, y, 2.5, 1.6, "#736344a6", -.48);
        for (const [ox, oy] of [[-1, -1.8], [.5, -2.3], [1.9, -1.7]] as const)
            ellipse(context, x + ox, y + oy, 1.0, .70, "#73634498");
    }
}

function paintWateredHeadland(state: SceneState, x: number, z: number) {
    const { context } = state;
    const [px, py] = projectTile(state, x + .36, z + .04);
    ellipse(context, px, py, 20, 5.4, "#664f3ba8", .44);
    for (let i = 0; i < 3; i++) {
        const [sx, sy] = projectTile(state, x + .15 + i * .19, z + .02 + i % 2 * .08);
        tuft(context, sx, sy, 6 + i % 2 * 2, true);
    }
}

/** Paints the newly fed channel and the growth along its banks. */
export function paintFedBank(state: SceneState, emit: MarkSink) {
    for (const { tile, alongX, details } of farmFedBanks(state.story)) {
        emit(tile, () => {
            const { context } = state;
            const [x, y] = tileCenter(state, tile);
            const angle = alongX ? .46 : -.46;
            if (alongX) paintWateredHeadland(state, ...tile);
            ellipse(context, x, y, 23, 6.8, alongX ? "#68634b87" : "#486c605e", angle);
            ellipse(context, x, y, 21, 4.7, alongX ? "#66969c" : "#6baca1", angle);
            ellipse(context, x - 3, y + (alongX ? -1 : 1), 13, 1.25, "#c2dfcba8", angle);
            for (const detail of details) paintDetailAt(context, ...projectTile(state, ...detail.position), detail);
            if (tile === REED_BANK) paintFreshTracks(state);
        }, `fed-bank:${tile.join(",")}`, 0, 72);
    }
}

function lightPool(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number) {
    context.save();
    context.translate(x, y);
    context.scale(width, height);
    const glow = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, "#ffd58583");
    glow.addColorStop(.45, "#f4b75e47");
    glow.addColorStop(1, "#f4b75e00");
    context.fillStyle = glow;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
}

/** Lights the cottage approach and sluice with the shared valley clock. */
export function paintFarmPathLight(state: SceneState, emit: MarkSink) {
    const light = farmLight(state);
    if (light === "golden") {
        emit([3, 3], () => {
            const { x, z, width, depth } = COTTAGE;
            const ground = (dx: number, dz: number) => projectTile(state, x + dx, z + dz);
            shape(state.context, [ground(width, .15), ground(width, depth),
                ground(width + .94, depth + .51), ground(width + .94, .6)], "#42565c52");
        }, "cottage-shadow");
        for (const [index, tile] of creekGlints.entries()) emit(tile, () => {
            const [x, y] = tileCenter(state, tile);
            ellipse(state.context, x, y, 18 - index * 2, 3.8, "#eace9066", -.42);
            ellipse(state.context, x + 4, y - 2, 8 - index * 1.2, .95, "#fff0b9ba", -.42);
        }, `creek-gold:${index}`, 0, 48);
    }
    if (light === "lantern") {
        emit([3, 2], () => {
            const [x, y] = projectTile(state, COTTAGE.x + COTTAGE.width + .34, COTTAGE.z + 1.06);
            lightPool(state.context, x, y, 27, 9);
        }, "cottage-light");
        emit(SLUICE, () => {
            const [x, y] = tileCenter(state, SLUICE);
            lightPool(state.context, x + 9, y + 1, 32, 10);
        }, "sluice-light", 0, 88);
    }
}

/** Draws the sluice lantern as part of the gate so it shares its depth order. */
export function paintSluiceLantern(state: SceneState, x: number, y: number) {
    const { context } = state;
    const lit = farmLight(state) === "lantern";
    if (lit) lightPool(context, x, y, 16, 16);
    shape(context, [[x - 5, y - 3], [x, y - 7], [x + 5, y - 3], [x + 4, y + 5], [x - 4, y + 5]], "#59463a");
    shape(context, [[x - 3, y - 2], [x + 3, y - 2], [x + 2, y + 3], [x - 2, y + 3]], lit ? "#ffe5a2" : "#ada080");
}

/** Locates the unevolved companion at the bank that received water. */
export function rillkinBank(story: StoryState | undefined): Tile | undefined {
    if (!story || story.form !== Form.Rillkin || story.stage < Stage.Morning || story.stage >= Stage.Evolved) return;
    if (story.channel === Channel.Clearing) return REED_BANK;
    if (story.channel === Channel.Farm) return FARM_CHANNEL;
}
