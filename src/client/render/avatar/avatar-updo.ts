import { ellipsoid, faceNormal, mapVec3s, rings, smooth, smoothNormals, type Mesh, type Ring, type Vec3 } from "../mesh";
import type { SalonShape } from "./avatar-cuts";

// Portrait coordinates in thousandths, measured from the brow plane at y = 3.
type Knot = readonly [x: number, height: number, depth: number, width: number];
type Paint = (mesh: Mesh, brightness: number, binding?: "waves" | "body") => void;

function sample(path: Knot[], step: number) {
    const index = Math.floor(step);
    const t = step - index;
    const value = (channel: number) => {
        const at = (offset: number) => path[Math.min(path.length - 1, Math.max(0, index + offset))]![channel]!;
        const a = at(-1), b = at(0), c = at(1), d = at(2);
        return (b + .5*t*((c-a) + t*((2*a-5*b+4*c-d) + t*(3*(b-c)+d-a)))) / 1000;
    };
    return { point: [value(0), 3 + value(1), value(2)] as Vec3, width: Math.max(.0005, value(3)) };
}

// Flatten each lock against the head, not against the camera. The painted streaks
// follow the cross section from root to tip even when a lock turns under the ear.
function ribbon(path: Knot[], depth: number, phase: number) {
    const rows = Array.from({ length: 1 + (path.length - 1) * 5 }, (_, i) => sample(path, i / 5));
    const frames = rows.map(({ point: [x,y,z], width }, i) => {
        const a = rows[Math.max(0, i - 1)]!.point, b = rows[Math.min(rows.length - 1, i + 1)]!.point;
        const u = faceNormal(a, b, [a[0]+x, a[1]+y-2.92, a[2]+z]);
        const v = faceNormal(a, [a[0]+u[0], a[1]+u[1], a[2]+u[2]], b);
        return { x, y, z, width, u, v };
    });
    const sides = 18;
    const mesh = rings("#ffffff", frames.map((_, i): Ring => [i, 1, 1]), sides, "open");
    mesh.vertices = mapVec3s(mesh.vertices, (s, row, r) => {
        const { x, y, z, width, u, v } = frames[row]!;
        const across = s * width, out = r * width * depth;
        return [x + across*u[0] + out*v[0], y + across*u[1] + out*v[1], z + across*u[2] + out*v[2]];
    });
    mesh.vertexColors = mapVec3s(mesh.vertices, (_, y, __, i) => {
        const t = Math.floor(i / sides) / (rows.length - 1);
        const strand = 2 * Math.PI * (i % sides) / sides + .14 * Math.sin(6*t + phase);
        const sheen = Math.max(0, Math.cos(22*y + phase)) ** 6;
        const light = .82 + .14*Math.cos(5*strand+phase) + .105*Math.sin(8*strand) + .15*sheen;
        return [light * 1.04, light, light * .97];
    });
    return smoothNormals(mesh);
}

function chignon(add: Paint, high: boolean, brim: boolean) {
    // A hat displaces the knot to the back, below its brim.
    const [cy, cz] = high && !brim ? [3.075, -.122] : [2.876, -.188];
    const radius = high ? .101 : .112;
    add(ellipsoid(["#ffffff", [0, cy, cz], [radius, .092, .089]], { rings: 14, sides: 28 }), .77);
    for (let i = 0; i < 9; i++) {
        const path: Knot[] = [];
        for (let j = 0; j <= 10; j++) {
            const t = j / 10, angle = 2 * Math.PI * i / 9 + 1.32*t;
            const r = Math.sin(.37 + 2.64*t);
            path.push([radius * 1020 * Math.sin(angle)*r, (cy-3)*1000 + 92*Math.cos(angle)*r,
                cz*1000 + 89*Math.cos(.37 + 2.64*t), 2 + 38*Math.sin(Math.PI*t)]);
        }
        add(ribbon(path, .49, i), .9 + .18*Math.sin(i*4));
    }
    if (high) return;
    // Weave three tapered sections around the roll, with each crossing above its neighbour.
    for (let i = 0; i < 3; i++) {
        const path: Knot[] = [];
        for (let j = 0; j <= 48; j++) {
            const a = j * Math.PI / 24, weave = a * 6 + i * Math.PI * 2 / 3;
            const r = 1 + .14 * Math.cos(weave);
            path.push([102 * Math.sin(a) * r, 80 * Math.cos(a) * r - 124, -248 + 13*Math.sin(weave), 15]);
        }
        add(ribbon(path, .87, i), 1 + .1*i);
    }
}

// Follow the clavicle before turning the ends forward. Vary the curl phase on each side.
function shoulderLocks(shape: SalonShape, sign: number, add: Paint) {
    const bob = shape === "lob", curls = shape === "curls";
    const drop = bob ? 643 : shape === "sweep" ? 858 : 776;
    for (let layer = 0; layer < 4; layer++) {
        const path: Knot[] = [];
        const phase = sign*.72 + layer*1.26;
        for (let i = 0; i <= 14; i++) {
            const t = i / 14;
            const fall = (drop - 24 * layer + 17 * Math.cos(phase)) * t;
            const turn = smooth(275, 526, fall);
            const arc = phase + t * (curls ? 23 : shape === "waves" ? 13 : 7);
            const width = (curls ? 23 : 29) * smooth(0, .19, t) * smooth(1, .65, t) + 1;
            const curl = (curls ? 33 : bob ? 8 : 24) * smooth(.05, .39, t);
            const x = 130 + 47*smooth(0, .23, t) + 18*turn + curl*Math.sin(arc) - (bob ? 43 : 20)*smooth(.81, 1, t);
            const z = 93 - layer*28 + 170*turn + curl*Math.cos(arc);
            path.push([sign*x, 7-fall, z, width]);
        }
        add(ribbon(path, .73, phase), 1.15 - .058*layer, "waves");
    }
}

/** Sweep the fringe away from the eyes, then gather the sides towards the actual tie. */
export function dressCrown(shape: SalonShape, brim: boolean, add: Paint) {
    const high = (shape === "bun" || shape === "pony") && !brim;
    const loose = !["bun", "braided", "pony", "low", "twins"].includes(shape);
    const middle = ["curtain", "straight", "twins", "low"].includes(shape);
    const stroke = (path: Knot[], light: number, phase: number, depth = .56) =>
        add(ribbon(path, depth, phase), light);
    const part = middle ? 2 : shape === "sweep" ? 73 : 45;
    for (const sign of [-1, 1]) {
        const wide = sign < 0 && !middle;
        const lift = shape === "twist" ? 20 : wide ? 7 : 0;
        if (["curtain", "waves", "lob", "sweep", "curls"].includes(shape)) shoulderLocks(shape, sign, add);
        if (brim) {
            stroke([[sign*66, 12, 72, 4], [sign*124, -38, 101, 19], [sign*155, -80, 85, 16],
                [sign*149, -140, 88, 6], [sign*156, -172, 87, 1]], 1.03, sign);
            // Below a brim the side hair still covers the temple and turns back to the nape.
            for (let i = 0; i < 3; i++) {
                stroke([[sign*118, -22 - 26*i, 70, 5], [sign*156, -48 - 30*i, 34, 24], [sign*163, -84 - 30*i, -28, 27],
                    [sign*143, -118 - 26*i, -92, 24], [sign*92, -140 - 22*i, -140, 5]], .96 + .07*i, sign*(i+1), .5);
            }
            continue;
        }
        // The large masses turn over the crown. Leave a narrow part between them.
        for (let i = 0; i < 5; i++) {
            const z = 92 - 29*i;
            const end = high ? 46 : -98;
            stroke([[part, 52, z, 2], [part*.56 + sign*36, 108 + lift, z-10, 25],
                [sign*(120-i*14), 72 + lift + 6*i, z-20, 33], [sign*(158-i*19), 12+11*i, z-100, 34],
                [sign*(123-i*15), end*.56 + i*8, -124-i*9, 30], [sign*17, end, -157, 2]],
                1.15 - .055*i, sign*i+2, .47);
        }
        // Tuck the inner edge under the fringe so no background shows through at three quarters.
        stroke([[sign*58, 8, 84, 5], [sign*103, 1, 116, 28], [sign*137, -36, 102, 27],
            [sign*154, -82, 45, 28], [sign*145, -118, -4, 3]], .89, 2+sign);
        const drop = wide ? 16 : -6;
        stroke([[part, 31, 94, 4], [part+sign*34, 87, 130, 32], [sign*80, 58-drop, 151, 41],
            [sign*148, -7-drop, 121, 34], [sign*182, -44, 58, 24], [sign*169, -55, -29, 21],
            [sign*132, -68, -99, 2]], 1.16, sign*2, .5);
        stroke([[part, 46, 128, 3], [part+sign*30, 37, 158, 19], [sign*72, -2-drop, 154, 23],
            [sign*130, -40-drop, 125, 18], [sign*175, -64, 87, 10], [sign*187, -108, 66, 1]],
            1.04, sign);
        if (wide) stroke([[part, 56, 122, 1], [sign*39, 64-drop, 169, 5], [sign*112, 14-drop, 163, 5],
            [sign*165, -32, 132, 4], [sign*202, -38, 78, 3], [sign*210, -17, 47, 1]], 1.48, sign);
        stroke([[part, 42, 116, 2], [sign*26, 76-drop, 156, 8], [sign*87, 33-drop, 174, 6],
            [sign*145, -16, 144, 3], [sign*193, -57, 97, 1]], .69, 2.4);
        if (wide) stroke([[part, 72, 81, 1], [sign*44, 115, 93, 9], [sign*112, 92, 83, 13],
            [sign*153, 55, 53, 8], [sign*182, 55, 33, 3], [sign*188, 69, 17, 1]], 1.23, .6);
        // A loose wisp breaks the hard edge between the temple and the ear.
        if (shape === "straight") { /* Long sleek lies flat at the temple. */ }
        else if (wide || middle) stroke([[sign*114, 18, 83, 6], [sign*149, -51, 97, 17], [sign*149, -119, 90, 13],
            [sign*176, -178, 73, 10], [sign*160, -226, 96, 6], [sign*132, -221, 100, 1]], 1.21, 3+sign);
        else stroke([[109, 20, 91, 4], [151,-64,108,14], [143,-108,113,12], [163,-179,99,9],
            [148,-242,119,6], [164,-288,125,4], [158,-313,124,1]], 1.21, 1.4);
        if (wide) stroke([[-106,30,85,5], [-162,-55,111,12], [-178,-96,124,8],
            [-188,-145,97,5], [-169,-166,89,1]], 1.32, 2);
        // Curtain bangs open from the part, pass outside each eye and end at the cheekbone.
        if (shape === "curtain") {
            stroke([[sign*5, 44, 131, 3], [sign*50, 24, 167, 21], [sign*114, -36, 153, 25],
                [sign*152, -108, 119, 17], [sign*158, -168, 101, 2]], 1.1, sign*1.7, .5);
            stroke([[sign*8, 40, 136, 3], [sign*66, 6, 170, 26], [sign*128, -66, 150, 30],
                [sign*160, -150, 116, 22], [sign*166, -232, 104, 12], [sign*150, -286, 112, 1]], 1.18, sign*2.3, .5);
        }
        if (loose) continue;
        for (let i = 0; i < 5; i++) {
            const y = -14 - i*31;
            const arc = Math.sin(i*2.7 + sign);
            stroke([[sign*95, y+20, 52, 2], [sign*(157-i*5), y+4, 39, 23], [sign*(166-i*4), y-23+10*arc, -23, 24],
                [sign*(147-i*6), y-14+14*arc, -94, 29], [sign*104, .7*y + (high ? 32 : -46), -145, 26],
                [sign*33, high ? 46 : -119, -164, 9]], .89+.12*Math.cos(i*4), sign*(i+1), .53);
        }
    }
    if (high) {
        for (let i = -3; i <= 3; i++) {
            const x = i * 31;
            stroke([[x*.52,-207,-71,2], [x,-183,-129+i*i*3,26], [x*1.14,-102,-176+i*i*4,32],
                [x*.79,-13,-166+i*i*3,33], [x*.49,62,-117,4]], .98+.12*Math.sin(3.7*i), i);
        }
    }
    if (!brim && shape === "sweep") {
        // The side sweep crosses the forehead above the brow and falls past the far cheek.
        for (let i = 0; i < 3; i++) {
            stroke([[part, 50 - 4*i, 124, 3], [26, 34 - 9*i, 166, 22], [-44, 6 - 12*i, 171, 30],
                [-118, -34 - 10*i, 147, 27], [-160, -112 - 14*i, 112, 16], [-168, -190 - 20*i, 98, 1]],
                1.14 - .07*i, .9 + i, .5);
        }
    } else if (!brim && !middle) stroke([[part, 50, 124, 3], [21, 28, 164, 12], [-8, -14, 160, 10],
        [-23, -42, 149, 5], [-46, -56, 140, 1]], 1.08, .9);
    if (shape === "braided" || shape === "bun") chignon(add, shape === "bun", brim);
}
