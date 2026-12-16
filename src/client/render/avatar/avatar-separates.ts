import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { ellipsoid, mapVec3s, packVec3s, rgb, rings, smooth, smoothNormals, thread, tint, unpackVec3s, type Mesh, type Ring, type Vec3 } from "../mesh";

/** Reuse the same waistband for the Promenade blouse and the independent lower pieces. */
export function addBottom(parts: Mesh[], style: Wardrobe, coat: string, lower: Vec3, shoeHeight: number) {
    const bottom = wardrobe.bottom[style.bottom];
    const shorts = bottom === "Trail shorts";
    const trousers = bottom === "Trousers";
    const dyed = "#" + lower.map(channel => Math.round(channel * 255).toString(16).padStart(2, "0")).join("");
    const fabric = !style.bottom ? coat : style.trousers || trousers ? dyed : shorts ? "#536356" : "#465970";
    const band = (profile: Ring[], color = fabric) => parts.push(rings(color, profile, 40));
    if (shorts || trousers) {
        band([[1.43,.335,.245], [1.56,.34,.251], [1.75,.302,.232], [1.97,.264,.216]]);
        for (const sign of [-1, 1]) {
            const x = sign * .165;
            const hem = shorts ? 1.075 : Math.max(.17, shoeHeight - .018);
            const width = shorts ? .156 : .118;
            const depth = shorts ? .185 : .132;
            const leg: Ring[] = [[hem, width, depth, 0, x]];
            if (trousers) {
                leg.push([1.04, .142, .162, 0, x]);
                parts.push(thread(tint(fabric, 1.25), [[x, hem, depth], [x, 1.04, .162],
                    [x, 1.32, .21], [x, 1.52, .222]], .003));
            }
            band([...leg, [1.32, .161, .21, 0, x], [1.52, .17, .222, 0, x]]);
            band([[hem, width + .002, depth + .002, 0, x],
                [hem + .045, width + .005, depth + .007, 0, x]], tint(fabric, 1.18));
            parts.push(thread(tint(fabric, 1.28), [[sign*.19,1.81,.184],[sign*.253,1.72,.143],[sign*.31,1.61,.101]], .004));
        }
    } else {
        const tone = rgb(fabric);
        const hem = style.bottom ? .96 : 1.44;
        const skirt = rings(fabric, Array.from({ length: 25 }, (_, i): Ring => {
            const t = i / 24;
            const fall = 1 - t;
            return [hem + (1.97 - hem) * t, .266 + fall * (style.bottom ? .15 : .119), .212 + fall * .085, .01];
        }), 96);
        const colors: Vec3[] = [];
        skirt.vertices = mapVec3s(skirt.vertices, (x, y, z): Vec3 => {
            const fall = smooth(1.95, hem, y);
            const a = Math.atan2(x, (z - .01) * 1.32);
            const fold = Math.cos(16 * a + .16 * fall);
            const depth = .057 * fold * fall;
            const light = .92 + .12 * fold * fall + (y < hem + .045 ? .14 : 0);
            const shade = (c: number) => Math.min(1, c * light);
            colors.push([shade(tone[0]), shade(tone[1]), shade(tone[2])]);
            return [x * (1 + depth), y + .006 * fold * fall, z * (1 + depth)];
        });
        skirt.vertexColors = packVec3s(colors);
        parts.push(smoothNormals(skirt));
    }
    band([[1.91,.282,.235,.01], [1.97,.275,.228,.01], [1.99,.27,.224,.01]], tint(fabric, .76));
    for (const sign of [-1, 1]) parts.push(ellipsoid(["#dcb574", [.054*sign,1.95,.239], [.012,.012,.008]]));
}

const pairs = {
    "Ankle boots": ["#55382d", .38], "Leather brogues": ["#372524", .165],
    "Thigh-high boots": ["#27242b", .92], "Suede loafers": ["#70452e", .15],
    "Creek wellies": ["#466548", .62], "Trail clogs": ["#9b7050", .14],
    "White sneakers": ["#f5f2e9", .18], Pumps: ["#802e45", .13], "Lace-up boots": ["#683a30", .39],
} as const;

/** The illustrated fallback keeps the selected shoe distinct even without a fitted kit. */
export function illustratedPair(style: Wardrobe, original: number) {
    const name = wardrobe.footwear[style.footwear]!;
    const [base, height] = name === "Signature" ? ["#55382d", original] as const : pairs[name];
    return { name, height, color: wardrobe.shoeDye[style.shoeDye]?.color || base };
}

/** Align each painted ankle with the shoe without pinching the shin down to a point. */
export function shoeFit(base: Mesh) {
    const ankles = [-1, 1].map(side => {
        const points = unpackVec3s(base.vertices).filter(([x, y]) => side * x > 0 && y > .2 && y < .34);
        if (!points.length) throw new Error("Missing illustrated ankle");
        const span = (axis: 0 | 2) => {
            const values = points.map(p => p[axis]);
            const lo = Math.min(...values), hi = Math.max(...values);
            return { center: (lo + hi) / 2, radius: Math.max(.035, (hi - lo) / 2) };
        };
        return { width: span(0), depth: span(2) };
    });
    return (x: number, y: number, z: number): Vec3 => {
        const { width, depth } = ankles[x < 0 ? 0 : 1]!;
        const blend = smooth(1.08, .68, y);
        const radius = .045 + .04 * smooth(.14, .65, y);
        const dx = (x - width.center) / width.radius;
        const dz = (z - depth.center) / depth.radius;
        const scale = radius / Math.sqrt(.35 + dx * dx + dz * dz);
        const u = (x < 0 ? -.16 : .16) + dx * scale;
        const v = dz * scale;
        return [x + (u - x) * blend, Math.max(.065 + .28 * y, y), z + (v - z) * blend];
    };
}

export function addShoes(parts: Mesh[], pair: ReturnType<typeof illustratedPair>) {
    const { name, color, height } = pair;
    const pumps = name === "Pumps";
    const white = name === "White sneakers";
    const sole = white ? "#fffaf0" : "#302129";
    for (const sign of [-1, 1]) {
        const x = sign * .16;
        if (pumps) {
            parts.push(rings(sole, [[.01,.016,.018,-.062,x], [.068,.021,.024,-.062,x], [.094,.038,.036,-.06,x]]));
            parts.push(rings(sole, [[.01,.061,.092,.114,x], [.027,.071,.105,.106,x]], 24));
            const upper = rings(color, [[.024,.071,.152,.055,x], [.043,.076,.157,.055,x],
                [.061,.072,.149,.052,x], [.083,.063,.105,.017,x], [.094,.052,.066,-.018,x]], 32);
            // Lift the arch and narrow the toe without changing the heel position.
            upper.vertices = mapVec3s(upper.vertices, (u, y, z) => [
                x + (u - x) * (1 - .42 * smooth(.116, .2, z)), y + .053 * smooth(.088, -.06, z), z,
            ]);
            parts.push(smoothNormals(upper));
            continue;
        }
        parts.push(rings(sole, [[.012,.082,.154,.05,x], [.054,.086,.16,.05,x]], 24));
        parts.push(rings(color, [[.043,.08,.157,.052,x], [.076,.086,.16,.05,x],
            [.11,.079,.139,.032,x], [height > .18 ? .165 : height,.07,.092,-.008,x]], 24));
        if (height > .18) {
            parts.push(rings(color, [[.145,.077,.105,0,x],[height-.021,.088,.097,0,x],
                [height,.09,.1,0,x]], 24));
            parts.push(rings(tint(color, 1.35), [[height-.028,.09,.1,0,x], [height,.091,.101,0,x]], 24));
        }
        if (name === "Leather brogues") {
            parts.push(thread(tint(color, 1.48), [[x-.074,.073,.118],[x,.104,.18],[x+.074,.073,.118]], .005));
        }
        if (name === "Suede loafers" || name === "Trail clogs") {
            parts.push(thread(name === "Suede loafers" ? "#d8ae68" : "#6e4836",
                [[x-.056,.108,.122],[x,.115,.173],[x+.056,.108,.122]], .011));
        }
        if (white || name === "Lace-up boots" || name === "Leather brogues") {
            for (let i = 0; i < (height > .18 ? 6 : 3); i++) {
                const y = .112 + i * .024, z = Math.max(.102, .172 - i * .034);
                parts.push(thread(white ? "#c4b598" : "#ca9d65", [[x-.034,y,z-.011],[x,y+.004,z],[x+.034,y,z-.011]], .005));
            }
        }
    }
}
