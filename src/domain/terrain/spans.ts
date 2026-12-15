import type { TerrainGrid } from "./grid";

/**
 * A rope bridge across a gorge. Deck tiles lie strictly between the two end tiles on one row (`axis: "x"`)
 * or one column (`axis: "z"`). `line` is that row's z or that column's x. The deck stands at `level`. The
 * ground under it stays walkable, so one tile can hold a walker on the deck and another on the floor.
 */
export type Span = {
    readonly axis: "x" | "z";
    readonly line: number;
    readonly from: number;
    readonly to: number;
    readonly level: number;
};

/** A tile, and `deck: 1` while the walker stands on a span's deck above it. */
export type SpanPosition = { readonly x: number; readonly z: number; readonly deck?: number };

const along = (span: Span, x: number, z: number) => span.axis === "x" ? [x, z] : [z, x];

/** The span whose deck covers this tile, if any. End tiles are ground, not deck. */
export function spanAt(spans: readonly Span[], x: number, z: number): Span | undefined {
    return spans.find((span) => {
        const [run, cross] = along(span, x, z);
        return cross === span.line && run! > span.from && run! < span.to;
    });
}

/**
 * The deck rule for one grid step. Returns the next position, `null` when a deck blocks the step, or
 * `undefined` when no span applies and the ground rules decide.
 * - From an end tile, a step along the axis climbs onto the deck.
 * - On the deck, steps follow the axis; the last one lands on the other end tile.
 * - A sideways step off the deck is blocked: the rails hold the walker on the bridge.
 */
export function spanStep(spans: readonly Span[], from: SpanPosition, dx: number, dz: number): SpanPosition | null | undefined {
    const x = from.x + dx, z = from.z + dz;
    if (from.deck) {
        const span = spanAt(spans, from.x, from.z);
        if (!span) return undefined;
        if ((span.axis === "x" ? dz : dx) !== 0) return null;
        return spanAt(spans, x, z) === span ? { x, z, deck: 1 } : { x, z };
    }
    const span = spanAt(spans, x, z);
    if (!span) return undefined;
    const [run, cross] = along(span, from.x, from.z);
    const atEnd = cross === span.line && (run === span.from || run === span.to);
    return atEnd ? { x, z, deck: 1 } : undefined;
}

/** Tiles kept free of scenery on each side of a span's line, so trees on the floor do not hide the deck or a walker beneath it. */
export const spanClearance = 4;

/**
 * Every tile within `spanClearance` of a span's line, end tiles included. Scenery stays off them, so
 * the deck, its ends and the floor walk beneath it stay open and in view.
 */
export function spanTiles(spans: readonly Span[]): [number, number][] {
    return spans.flatMap((span) => Array.from({ length: span.to - span.from + 1 }, (_, i) =>
        Array.from({ length: spanClearance * 2 + 1 }, (_, j): [number, number] => {
            const run = span.from + i, lane = span.line - spanClearance + j;
            return span.axis === "x" ? [run, lane] : [lane, run];
        })).flat());
}

/** Reject span data that would strand a walker or bridge nothing. Throws, so a bad map fails at import. */
export function validateSpans(spans: readonly Span[], terrain: TerrainGrid, name: string) {
    for (const span of spans) {
        const label = `${name} span ${span.axis}=${span.line} ${span.from}..${span.to}`;
        if (span.to - span.from < 2) throw new Error(`${label} needs at least one deck tile.`);
        for (const run of [span.from, span.to]) {
            const [x, z] = span.axis === "x" ? [run, span.line] : [span.line, run];
            if (!terrain.is(x, z, "walk") || terrain.level(x, z) !== span.level) {
                throw new Error(`${label} must end on walkable ground at level ${span.level}.`);
            }
        }
        for (let run = span.from + 1; run < span.to; run++) {
            const [x, z] = span.axis === "x" ? [run, span.line] : [span.line, run];
            if (terrain.level(x, z) >= span.level) throw new Error(`${label} crosses ground at or above its deck.`);
        }
        const overlap = spans.find((other) => other !== span && Array.from({ length: span.to - span.from - 1 },
            (_, i) => span.axis === "x" ? [span.from + 1 + i, span.line] : [span.line, span.from + 1 + i])
            .some(([x, z]) => spanAt([other], x!, z!)));
        if (overlap) throw new Error(`${label} overlaps another span.`);
    }
}
