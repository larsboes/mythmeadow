import type { Tile } from "../../../domain/map";
import type { Span } from "../../../domain/terrain/spans";
import { districts } from "../../../domain/valley-map";
import { groundHeight, LEVEL_HEIGHT, projectTile, shape, type DistrictDraw, type SceneState } from "./projection";

/**
 * Draw order on one deck tile: a floor walker at `x + z + 1`, then the deck, then a deck walker. Avatars
 * add `deckAvatarDepth` while on a deck.
 */
const deckDepth = 1.2;
export const deckAvatarDepth = .4;

const plankTones = ["#bc9467", "#a57e58", "#c6a174", "#b38a61"] as const;

/** Emit one drawable per deck tile of each rope bridge in the scene's district. */
export function paintRopeBridges(state: SceneState, drawables: DistrictDraw[]) {
    const zone = state.zone;
    for (const span of districts[zone]?.spans ?? []) {
        for (let run = span.from + 1; run < span.to; run++) {
            const tile: Tile = span.axis === "x" ? [run, span.line] : [span.line, run];
            const rise = span.level * LEVEL_HEIGHT - groundHeight(zone, ...tile);
            drawables.push({
                depth: tile[0] + tile[1] + deckDepth, tile, elevation: rise,
                paint: () => paintDeckTile(state, span, run, rise),
            });
        }
    }
}

/** One tile of planks with rope rails. `u` runs along the span and `v` across it, as in plank runs over water. */
function paintDeckTile(state: SceneState, span: Span, run: number, rise: number) {
    const ctx = state.context;
    const at = (u: number, v: number): [number, number] => span.axis === "x" ? [u, span.line + v] : [span.line + v, u];
    const deck = (u: number, v: number, h = 0) => projectTile(state, ...at(u, v), rise + h);
    const plank = (u: number, v: number, length: number, width: number, h: number, color: string) =>
        shape(ctx, [deck(u, v, h), deck(u + length, v, h), deck(u + length, v + width, h), deck(u, v + width, h)], color);
    const first = run === span.from + 1, last = run === span.to - 1;
    // Reach a little onto each end tile so the deck meets the cliff lip.
    const start = run - (first ? .2 : 0), end = run + 1 + (last ? .2 : 0);
    // Sag toward the middle of the span, measured in pixels at this tile's ends.
    const middle = (span.from + span.to) / 2, half = (span.to - span.from) / 2;
    const sag = (u: number) => -3 * (1 - ((u - middle) / half) ** 2);
    // Underside beam, then the plank bed and the boards.
    shape(ctx, [deck(start, .86, sag(start)), deck(end, .86, sag(end)), deck(end, .86, sag(end) - 4), deck(start, .86, sag(start) - 4)], "#3e2e24");
    plank(start, .12, end - start, .74, (sag(start) + sag(end)) / 2 - 1, "#5c4534");
    const boards = Math.ceil((end - start) * 7), step = (end - start) / boards;
    for (let i = 0; i < boards; i++) {
        const u = start + i * step;
        plank(u, .14, step - .03, .70, sag(u + step / 2), plankTones[(run * 7 + i) % plankTones.length]!);
    }
    // Rope rails on posts at the span's ends, hanging between them.
    for (const [v, tone] of [[.08, "#cca372"], [.92, "#9c754d"]] as const) {
        const rail = (u: number) => deck(u, v, 12 + sag(u) * 1.6);
        shape(ctx, [rail(start), rail(end), deck(end, v, 10.6 + sag(end) * 1.6), deck(start, v, 10.6 + sag(start) * 1.6)], tone);
        for (const u of [first ? span.from + .9 : undefined, last ? span.to + .1 : undefined]) {
            if (u === undefined) continue;
            shape(ctx, [deck(u - .04, v, -2), deck(u + .04, v, -2), deck(u + .04, v, 15), deck(u - .04, v, 15)], "#6b4d37");
        }
    }
}
