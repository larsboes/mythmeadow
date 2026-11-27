import { COTTAGE, type Tile } from "../../../domain/map";
import { addScenery, type TerrainLayer } from "./scenery";
import { Channel, FARM_CHANNEL, Form, OFFERING_STONE, REED_BANK, SLUICE, Stage, type StoryState } from "../../../domain/story";
import { farmFedBanks, scatterFarmEdges, type FarmDetail } from "./farm-scatter";
import { ellipse, projectTile, shape, tileCenter, type MarkSink, type Point, type SceneState } from "./projection";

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

/** A low, flat-topped offering stone, tied into the sod with smaller stones and moss. */
export function paintOfferingStone(state: SceneState) {
    const { context } = state;
    const [x, y] = tileCenter(state, OFFERING_STONE);
    ellipse(context, x + 2, y + 1, 21, 8, "#38584262");
    const rim: Point[] = [[x - 16, y - 4], [x - 9, y - 12], [x + 8, y - 13], [x + 16, y - 7], [x + 11, y - 1], [x - 5, y + 1]];
    shape(context, [rim[0]!, ...rim.slice(3).toReversed(), [x + 16, y - 1], [x + 10, y + 5], [x - 6, y + 6], [x - 17, y + 1]], "#687363");
    shape(context, rim, "#abae92");
    shape(context, [[x - 14, y - 5], [x - 9, y - 10], [x + 3, y - 11], [x - 4, y - 7]], "#c6c5a7");
    ellipse(context, x + 8, y + 2, 5, 1.4, "#6e8f53", -.18);
    stone(context, x + 15, y + 5, false, .7);
    stone(context, x - 15, y + 2, false, .5);
    if (state.story?.stage === Stage.Waiting) {
        ellipse(context, x, y - 8, 6, 2.2, "#68645183");
        ellipse(context, x, y - 12, 4.6, 4.8, "#e5ad46");
        ellipse(context, x - 1.4, y - 13.2, 1.9, 2, "#ffe6a0");
    }
}

/** The old sluice is a gate across a stone-lined inlet, not a freestanding fence. */
export function paintFarmSluice(state: SceneState) {
    const { context } = state;
    const at = (x: number, z: number, h = 0) => projectTile(state, SLUICE[0] + x, SLUICE[1] + z, h);
    const slab = (a: number, b: number, c: number, d: number, h: number, color: string) =>
        shape(context, [at(a, c, h), at(b, c, h), at(b, d, h), at(a, d, h)], color);
    const left = .12, creek = 1.31;
    ellipse(context, ...at(.50, .55), 25, 11, "#324c3b55", .32);
    slab(left, creek, .34, .72, -3, "#4e6860");
    slab(.63, creek, .36, .69, -3, "#327577");
    slab(.81, creek - .05, .48, .51, -3, "#89baaa");
    for (const bank of [.26, .69]) {
        shape(context, [at(left, bank, 3), at(1.18, bank, 3), at(1.18, bank, -3), at(left, bank, -3)], "#70674f");
        for (let block = 0; block < 4; block++) {
            const x = left + block * .27;
            slab(x, x + .25, bank, bank + .12, 3, block % 2 ? "#a39777" : "#bcac89");
        }
    }
    const timber = (x: number, a: number, b: number, low: number, high: number, color: string) =>
        shape(context, [at(x, a, low), at(x, b, low), at(x, b, high), at(x, a, high)], color);
    const gate = .49;
    for (let i = 0; i < 5; i++) timber(gate, .35 + i * .07, .41 + i * .07, -1, 12, i % 2 ? "#776044" : "#856d4d");
    timber(gate, .24, .84, 13, 17, "#614d37");
    slab(gate - .09, gate + .08, .24, .84, 17, "#a8875b");
    for (const bank of [.25, .73]) {
        timber(gate - .08, bank, bank + .10, 3, 21, "#614e3b");
        slab(gate - .08, gate + .04, bank, bank + .10, 21, "#ad8a60");
    }
    const [wx, wy] = at(gate - .10, .53, 16);
    ellipse(context, wx, wy, 4.5, 5.5, "#453d32", -.3);
    ellipse(context, wx, wy, 2.6, 3.4, "#ad9368", -.3);
    paintSluiceLantern(state, ...at(gate - .03, .78, 22));
}

/** Draws the sluice lantern as part of the gate so it shares its depth order. */
function paintSluiceLantern(state: SceneState, x: number, y: number) {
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
