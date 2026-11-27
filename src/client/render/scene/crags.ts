import { districtRock } from "./district-themes";
import { farmArtRandom } from "./farm-scatter";
import { mixHex } from "./landscape-verge";
import { ellipse, shape, type Point } from "./projection";

// Width, height and silhouette are independent of collision and terrace elevation.
const profiles = {
    boulder: [[-1, -.11], [-.92, -.53], [-.48, -.92], [.24, -1], [.87, -.63], [1, -.10], [.15, .08]],
    slab: [[-1, -.06], [-.91, -.7], [-.43, -.87], [.68, -1], [.89, -.69], [1, -.09], [.12, .08]],
    spire: [[-.85, -.05], [-.64, -.54], [-.31, -.76], [.21, -1], [.55, -.67], [.85, -.08], [.10, .06]],
} as const;

type Profile = keyof typeof profiles;
const formations = [
    [[-8, 0, 19, 28, "boulder"], [15, 3, 12, 13, "boulder"]],
    [[-1, 0, 26, 20, "slab"], [-13, 5, 13, 9, "slab"]],
    [[8, -1, 17, 39, "spire"], [-11, 2, 13, 20, "spire"], [8, 6, 15, 11, "slab"]],
    [[0, 0, 22, 30, "slab"], [-17, 2, 13, 16, "boulder"], [16, 5, 12, 12, "slab"]],
] as const satisfies readonly (readonly (readonly [number, number, number, number, Profile])[])[];

function paintStone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, profile: Profile,
    rock: ReturnType<typeof districtRock>, random: () => number, snow: boolean) {
    const points = profiles[profile];
    const at = (index: 0 | 1 | 2 | 3 | 4 | 5 | 6): Point => [x + points[index][0] * w, y + points[index][1] * h];
    const a = at(0), b = at(1), c = at(2), d = at(3), e = at(4), f = at(5), g = at(6);
    const fold: Point = [x + w * .13, y - h * .61];
    const crown = mixHex(rock.lit, "#d7d5c2", .25);
    shape(ctx, [a, b, c, d, e, f, g], rock.shade);
    shape(ctx, [a, b, c, fold, g], rock.lit);
    shape(ctx, [c, d, e, fold], crown);
    shape(ctx, [fold, e, f, g], mixHex(rock.shade, rock.seam, .28));
    if (snow || random() < .38) {
        const cap: Point = [x + w * .08, y - h * (snow ? .65 : .81)];
        shape(ctx, [c, d, [e[0] - w * .14, e[1] - h * .06], cap], snow ? "#e8eeeb" : mixHex(rock.lip, crown, .23));
    }
    ctx.beginPath();
    ctx.moveTo(x - w * .63, y - h * .38);
    ctx.lineTo(x + w * .05, y - h * .33);
    ctx.lineTo(x + w * .65, y - h * .43);
    ctx.lineWidth = .85;
    ctx.strokeStyle = rock.seam + "80";
    ctx.stroke();
}

/** Build rock silhouettes from the district stone palette and a stable per-tile seed. */
export function paintCrag(ctx: CanvasRenderingContext2D, x: number, y: number, zone: number, seed: number,
    snow: boolean, connected: boolean, size = 1) {
    const random = farmArtRandom(seed);
    const rock = districtRock(zone);
    const formation = formations[Math.floor(random() * formations.length)]!;
    const scale = size * (connected ? 1.12 : 1);
    const mirror = random() < .5 ? -1 : 1;
    ellipse(ctx, x + 3 * size, y + 4 * size, 29 * scale, 11 * size, "#24332a5c");
    for (const [dx, dy, w, h, profile] of formation) {
        paintStone(ctx, x + dx * mirror * size, y + dy * size, w * scale * (.91 + random() * .18),
            h * scale * (.88 + random() * .24), profile, rock, random, snow);
    }
    for (let i = 0; i < 4; i++) ellipse(ctx, x + (-26 + random() * 52) * size,
        y + (5 + random() * 6) * size, (1.2 + random() * 2) * size, 1.2 * size, rock.lit);
}
