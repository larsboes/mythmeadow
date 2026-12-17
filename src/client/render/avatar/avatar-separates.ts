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
        parts.push(pleatedSkirt(fabric, !!style.bottom));
    }
    band([[1.91,.282,.235,.01], [1.97,.275,.228,.01], [1.99,.27,.224,.01]], tint(fabric, .76));
    for (const sign of [-1, 1]) parts.push(ellipsoid(["#dcb574", [.054*sign,1.95,.239], [.012,.012,.008]]));
}

/** Share the fold profile, not the illustrated figure’s solid hem. */
export function pleatedSkirt(fabric: string, separate: boolean, ends: "closed" | "open" = "closed") {
    const hem = separate ? .96 : 1.44;
    const tone = rgb(fabric);
    const skirt = rings(fabric, Array.from({ length: 25 }, (_, i): Ring => {
        const t = i / 24;
        const fall = 1 - t;
        return [hem + (1.97 - hem) * t, .266 + fall * (separate ? .15 : .119), .212 + fall * .085, .01];
    }), 96, ends);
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
    return smoothNormals(skirt);
}

export function bottomColor(index: number) {
    return ["#35353b", "#3d2e28", "#2b2c33", "#e5dac5", "#6d262c", "#4a5844", "#43486a"][index] ?? "#35353b";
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

export function addShoes(parts: Mesh[], pair: ReturnType<typeof illustratedPair>, stance = .16) {
    const { name, color, height } = pair;
    const pumps = name === "Pumps";
    const white = name === "White sneakers";
    const sole = white ? "#fffaf0" : "#302129";
    for (const sign of [-1, 1]) {
        const x = sign * stance;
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
        const rubber = name === "Creek wellies";
        const riding = name === "Thigh-high boots";
        const welt = tint(color, 1.34);
        const heel = rubber || name === "Trail clogs" || white ? .014 : .036;
        parts.push(rings(sole, [[.009,.061,.063,-.045,x],[heel+.014,.068,.07,-.044,x]], 24));
        const soleMesh = rings(sole, [[.009,.079,.157,.054,x], [.032,.082,.163,.054,x],
            [.038,.081,.162,.054,x]], 32);
        soleMesh.vertices = mapVec3s(soleMesh.vertices, (u,y,z) => {
            const arch = smooth(.11,-.04,z);
            return [x+(u-x)*(1-.19*arch),y+(heel-.009)*arch+.009*smooth(.16,.21,z),z];
        });
        parts.push(smoothNormals(soleMesh));
        const upper = rings(color, [[.03,.079,.159,.054,x],[.058,.082,.162,.054,x],
            [.078,.08,.144,.045,x],[.106,.073,.103,.015,x],[height > .18 ? .166 : height,.063,.078,-.007,x]], 32);
        upper.vertices = mapVec3s(upper.vertices, (u,y,z) => {
            const rear = smooth(.1,-.04,z);
            return [x+(u-x)*(1-.2*rear*smooth(.14,.07,y)),y+(heel-.009)*rear*smooth(.135,.04,y),z];
        });
        parts.push(smoothNormals(upper));
        if (height > .18) {
            const shaft: Ring[] = [[.128,.069,.094,.001,x], [.168,.065,.079,-.006,x],
                [.195,.068,.082,-.007,x], [.214,.064,.076,-.008,x]];
            if (height > .45) shaft.push([.33,.075,.09,-.011,x],[.49,.092,.102,-.012,x]);
            if (riding) shaft.push([.64,.096,.105,-.014,x],[.76,.083,.093,-.002,x],[.85,.087,.092,.007,x]);
            const radius = riding ? .096 : rubber ? .1 : .081;
            const depth = radius + .011;
            shaft.push([height-.028,radius,depth,0,x], [height,radius+.002,depth,0,x]);
            parts.push(rings(color, shaft, 32));
            parts.push(rings(rubber ? "#c9ab71" : welt, [[height-.028,radius+.001,depth+.001,0,x],
                [height-.022,radius+.004,depth+.004,0,x],[height,radius+.003,depth+.002,0,x]], 32));
            if (!rubber) {
                parts.push(rings(tint(color, .75), [[.183,.069,.084,-.006,x],[.209,.068,.081,-.006,x]], 24));
                const buckle = x + sign*.062;
                parts.push(ellipsoid(["#c9a46e",[buckle,.196,.03],[.008,.014,.021]], { rings: 6, sides: 12 }));
                parts.push(ellipsoid([color,[buckle+sign*.003,.196,.03],[.007,.008,.014]], { rings: 6, sides: 12 }));
            }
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
