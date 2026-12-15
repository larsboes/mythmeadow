import { styleShops, TOWN_BUILDINGS } from "../../../domain/map";
import { willowParcels, type WillowParcel } from "../../../domain/willowbank";
import { farmArtRandom } from "./farm-scatter";
import { ellipse, shape, SX, SY, type Point, type SceneState } from "./projection";
import { addScenery, type TerrainLayer } from "./scenery";
import { blooms, dressHouse, paintPlinth, type Dressing } from "./willow-dressing";

type House = {
    wall: string; shade: string; timber: string; roof: string; dark: string; rim: string;
    door: string; eaves: number; ridge: number; sign?: string; cloth?: string; dressing?: Dressing;
};

const willowHouses = {
    tailor: { wall: "#e0c39c", shade: "#ae9476", timber: "#664e3d", roof: "#8c5145", dark: "#623f38",
        rim: "#c48462", door: "#476259", eaves: 61, ridge: 87, sign: styleShops[0].name, cloth: "#a95143",
        dressing: { blooms: blooms.rose, box: "#6e4b38", shutter: "#4f6b62" } },
    salon: { wall: "#ddd0b3", shade: "#9f9892", timber: "#64545a", roof: "#686078", dark: "#4e465a",
        rim: "#9590a9", door: "#675c7d", eaves: 55, ridge: 83, sign: styleShops[1].name, cloth: "#779485",
        dressing: { blooms: blooms.lavender, box: "#5d5468", shutter: "#6e6488" } },
    cottage: { wall: "#d6bd8e", shade: "#a29570", timber: "#65533f", roof: "#94734c", dark: "#694f36",
        rim: "#b99a6c", door: "#805747", eaves: 47, ridge: 73,
        dressing: { blooms: blooms.meadow, box: "#6b5440", shutter: "#7d5a47" } },
    bistro: { wall: "#e3c594", shade: "#b59b76", timber: "#664f42", roof: "#964d45", dark: "#673c37",
        rim: "#cc8162", door: "#7c4640", eaves: 47, ridge: 73, sign: TOWN_BUILDINGS[0].name, cloth: "#a45041",
        dressing: { blooms: blooms.marigold, box: "#6b4535", shutter: "#7c4640" } },
    workshop: { wall: "#a68a64", shade: "#8e7256", timber: "#614d3d", roof: "#716e56", dark: "#524f3f",
        rim: "#989476", door: "#604738", eaves: 46, ridge: 67 },
    atelier: { wall: "#d7bda5", shade: "#a58e84", timber: "#5d4557", roof: "#675474", dark: "#4d405d",
        rim: "#9383a1", door: "#6b536d", eaves: 51, ridge: 77, sign: TOWN_BUILDINGS[1].name, cloth: "#7a5878",
        dressing: { blooms: blooms.lavender, box: "#5a4656", shutter: "#6b536d" } },
    meadowPlot: { wall: "#b39d7b", shade: "#8c7a60", timber: "#6a553f", roof: "#857a62", dark: "#635a47",
        rim: "#a89d80", door: "#5c4a38", eaves: 36, ridge: 56 },
    meadowCottage: { wall: "#e2cfb0", shade: "#b3a184", timber: "#5e4c3d", roof: "#4d7482", dark: "#375560",
        rim: "#7ea8b6", door: "#8a5a44", eaves: 49, ridge: 76, sign: "Meadow Cottage", cloth: "#5a8e94",
        dressing: { blooms: blooms.rose, box: "#5e4c3d", shutter: "#4d7482" } },
} as const satisfies Record<string, House>;

/** Building art and construction variants used in both views. */
export const willowBuildings = [
    [willowParcels.bistro, willowHouses.cottage, willowHouses.bistro, "bistro"],
    [willowParcels.tailor, willowHouses.tailor, undefined, undefined],
    [willowParcels.salon, willowHouses.salon, undefined, undefined],
    [willowParcels.atelier, willowHouses.workshop, willowHouses.atelier, "atelier"],
    [willowParcels.cottage, willowHouses.meadowPlot, willowHouses.meadowCottage, "cottage"],
] as const;

export function willowHouseAtNight(state: Pick<SceneState, "timeMode">) {
    return state.timeMode === "dusk" || state.timeMode === "starlight";
}

/** Fixed footprints bake once; lights and construction swap in immutable variants at the same depth. */
export function addWillowBuildings(state: SceneState, layers: TerrainLayer[], lit: () => boolean) {
    for (const [i, [parcel, house, upgrade, flag]] of willowBuildings.entries()) {
        const [x, z] = parcel.tile;
        const [width, depth] = parcel.size;
        addScenery(state, layers, [x + width - .20, z + depth - .20], 115, 138, 65, 25,
            (ctx, px, py, variant) => paintHouse(ctx, px, py, parcel, (variant & 2 ? upgrade : house) ?? house, Boolean(variant & 1), i),
            () => Number(lit()) | (flag && state.town[flag] ? 2 : 0));
    }
}

function paintHouse(ctx: CanvasRenderingContext2D, x: number, y: number, parcel: WillowParcel, house: House, lit: boolean, index: number) {
    const { wall, shade, timber, roof, dark, rim, eaves, ridge, sign, cloth } = house;
    const [width, depth] = parcel.size;
    const facesX = parcel.face === "court-x";
    const u = (facesX ? depth : width) / 2 - .15;
    const v = (facesX ? width : depth) / 2 - .16;
    const offsetX = width / 2 - .20, offsetZ = depth / 2 - .20;
    const at = (a: number, b: number, h = 0): Point => {
        const dx = (facesX ? b : a) - offsetX, dz = (facesX ? a : b) - offsetZ;
        return [x + (dx - dz) * SX, y + (dx + dz) * SY - h];
    };
    const p = (points: (readonly [number, number, number?])[], color: string) => shape(ctx, points.map((pt) => at(...pt)), color);
    const face = (a: number, b: number, low: number, high: number, color: string, plane = v + .004) =>
        p([[a, plane, low], [b, plane, low], [b, plane, high], [a, plane, high]], color);
    const side = (a: number, b: number, low: number, high: number, color: string) =>
        p([[u, a, low], [u, b, low], [u, b, high], [u, a, high]], color);
    const [cx, cy] = at(0, 0);
    ellipse(ctx, cx + 8, cy + 8, 57, 21, "#3c523d65", .12);
    side(-v, v, 0, eaves, facesX ? wall : shade);
    face(-u, u, 0, eaves, facesX ? shade : wall);
    side(-v, v, 0, 8, "#797367");
    face(-u, u, 0, 8, "#9e8f77");
    for (const a of [-u, u - .054]) face(a, a + .054, 8, eaves, timber);
    side(-v, v, eaves - 6, eaves, timber);
    face(-u, u, eaves - 5, eaves, timber);

    // Match the threshold to the center of the actual interaction tile.
    const door = (facesX ? parcel.door[1] - parcel.tile[1] - depth / 2 : parcel.door[0] - parcel.tile[0] - width / 2) + .5;
    const trim = lit ? "#f8ce85" : "#6e8582";
    const pane = lit ? "#ffe1a0" : "#96aca6";
    p([[door - .27, v], [door + .27, v], [door + .27, v + .25], [door - .27, v + .25]], "#c0b298");
    face(door - .22, door + .22, 0, 35, timber);
    face(door - .172, door + .171, 2, 32, house.door, v + .009);
    face(door - .10, door + .10, 18, 28, trim, v + .012);
    const [knobX, knobY] = at(door + .112, v + .017, 13);
    ellipse(ctx, knobX, knobY, 1.4, 1.45, "#ddbc82");
    const window = door > 0 ? -.38 : .38;
    for (const [a, b, lo, hi, color] of [
        [window - .22, window + .22, 15, 36, timber], [window - .18, window + .18, 18, 33, pane],
        [window - .015, window + .015, 17, 34, timber], [window - .19, window + .19, 25, 26.5, timber],
        [window - .265, window + .265, 13, 16, rim],
    ] as const) face(a, b, lo, hi, color, v + .015);
    for (const s of [-.46, .30]) {
        side(s - .12, s + .12, 17, 35, timber);
        side(s - .09, s + .09, 20, 32, trim);
        side(s - .014, s + .014, 19, 33, timber);
    }
    const frame = { ctx, at, face, side, u, v, random: farmArtRandom(331 + index * 613) };
    paintPlinth(frame);
    if (house.dressing) dressHouse(frame, house.dressing, window, door);

    if (sign) {
        face(-.74, .74, eaves - 13, eaves + 1, timber, v + .016);
        ctx.save();
        const [tx, ty] = at(0, v + .019, eaves - 7);
        ctx.translate(tx, ty);
        const handedness = facesX ? -1 : 1;
        ctx.transform(1, .5 * handedness, 0, 1, 0, 0);
        ctx.textAlign = "center";
        ctx.font = "bold 7px system-ui";
        ctx.fillStyle = "#f9e8be";
        ctx.fillText(sign, 0, 2, 40);
        ctx.restore();
    }
    if (cloth) {
        const lo = window - .29, hi = window + .29;
        for (let i = 0; i < 6; i++) {
            const a = lo + (hi - lo) * i / 6, b = a + (hi - lo) / 6;
            const color = i % 2 ? "#e4d0a7" : cloth;
            p([[a, v, 43], [b, v, 43], [b, v + .23, 40], [a, v + .23, 40]], color);
            face(a, b, 37, 40, color, v + .23);
        }
    }

    const w = u + .12, front = v + .09, back = -front;
    p([[-w, v, eaves - 1], [w, v, eaves - 1], [0, v, ridge]], facesX ? shade : wall);
    p([[-w, back, eaves], [0, back, ridge], [0, front, ridge], [-w, front, eaves]], dark);
    p([[0, back, ridge], [w, back, eaves], [w, front, eaves], [0, front, ridge]], roof);
    const slope = (a: number) => ridge - a * (ridge - eaves) / w;
    const random = farmArtRandom(919 + index * 797);
    for (let row = 0; row < 9; row++) {
        const a = row * w / 9, b = a + w / 12;
        for (let k = back - (row % 2) * .10; k < front; k += .19) {
            const start = Math.max(back, k), end = Math.min(front, k + .175);
            if (end <= start) continue;
            p([[a, start, slope(a)], [a, end, slope(a)], [b, end, slope(b)], [b, start, slope(b)]],
                (random() > .50 ? dark : rim) + "7d");
        }
    }
    p([[0, front, ridge + .7], [w, front, eaves + .4], [w, front, eaves - 3], [0, front, ridge - 2],
        [-w, front, eaves - 3], [-w, front, eaves + .4]], timber);
    p([[0, back, ridge + 2], [.039, back, ridge], [.039, front, ridge], [0, front, ridge + 2]], rim);
    const h = slope(.25) - 4, top = ridge + (index === 2 ? 6 : 12);
    p([[.25, -.31, h], [.46, -.31, h - 4], [.46, -.31, top], [.25, -.31, top]], "#9e7864");
    p([[.46, -.31, h - 4], [.46, -.51, h - 4], [.46, -.51, top], [.46, -.31, top]], "#775b51");
    p([[.22, -.55, top], [.5, -.55, top], [.5, -.28, top], [.22, -.28, top]], "#b28c71");
}