import { wardrobe, type Wardrobe } from "../../../domain/characters";
import { ellipsoid, mapVec3s, rings, smooth, smoothNormals, thread, tint, type Ring } from "../mesh";
import type { Study } from "./avatar-cast";
import { bottomColor, pleatedSkirt } from "./avatar-separates";
import { separateLegs } from "./avatar-shoes";
import { bootLift, hasBootShaft } from "./avatar-travel";
import type { FittedMesh } from "./avatar-study";

/** The bindings of a figure's lower half: legs, skirt with its hem trim, and shoes. */
export const lower: ReadonlySet<FittedMesh["binding"]> = new Set(["leg", "skirt", "boot"]);

/** The pieces of a kit that this wardrobe shows. */
export const shownPieces = (kit: FittedMesh[], style: Wardrobe) =>
    kit.some(part => part.wear) ? kit.filter(part => !part.wear || part.wear(style)) : kit;

/** Keep the wearer's upper panels and rig. Only the original legs, skirt, hem trim and shoes leave. */
export function fitBottom(study: Study, kit: FittedMesh[], style: Wardrobe): FittedMesh[] {
    const parts = kit.filter(m => !lower.has(m.binding));
    const { legs, feet, shaft } = separateLegs(study, kit, style);
    const cuff = hasBootShaft(style, study.key) ? shaft + bootLift(style) : shaft;
    const { stance } = study.recipe.shape;
    const bottom = wardrobe.bottom[style.bottom];
    const skirt = bottom === "Pleated skirt";
    const shorts = bottom === "Trail shorts";
    const cloth = style.trousers ? bottomColor(style.trousers) : skirt ? "#465970" : shorts ? "#536356" : bottomColor(0);
    // Keep the calf inside high boots. The knee and the shoe itself keep their original positions.
    if ((skirt || shorts) && cuff > .35) {
        legs.vertices = mapVec3s(legs.vertices, (x, y, z) => {
            const tuck = smooth(cuff + .02, cuff - .08, y);
            const center = Math.sign(x) * stance;
            return [x + (center - x) * tuck * .42, y, z * (1 - tuck * .42)];
        });
    }
    parts.push(legs, ...feet);
    if (skirt) {
        const panel = pleatedSkirt(cloth, true, "open");
        // Clear the hips under the waistband, then let the hem follow the leading knee.
        panel.vertices = mapVec3s(panel.vertices, (x, y, z) => {
            const seat = smooth(1.95, 1.62, y) * smooth(1.18, 1.62, y);
            return [x * (1 + seat * .056), y, z * (1 + seat * .13) - seat * .012];
        });
        parts.push({ ...smoothNormals(panel), binding: "skirt" });
    } else {
        parts.push({ ...rings(cloth, [[1.45,.284,.174,-.009], [1.54,.314,.204,-.015],
            [1.65,.325,.227,-.02], [1.77,.305,.217,-.015], [1.95,.258,.191]], 48), binding: "leg" });
        for (const sign of [-1, 1]) {
            // A whole cross section must stay on its own side of the rig's leg split.
            const hem = shorts ? 1.09 : Math.max(.155, cuff - .06);
            const x = sign * stance * (shorts ? .85 : 1);
            const width = shorts ? .118 : .107;
            const depth = shorts ? .137 : .126;
            const leg: Ring[] = [[hem, width, depth, 0, x]];
            if (!shorts) {
                leg.push([1.045, .115, .134, .01, sign * stance * .86]);
                parts.push({ ...thread(tint(cloth, 1.3), [[x, hem, depth],
                    [sign * stance * .86, 1.045, .144], [sign * stance * .81, 1.31, .157]], .0025), binding: "leg" });
            }
            leg.push([1.31,.132,.157,0,sign * stance * .81], [1.49,.14,.181,-.012,sign * .145],
                [1.61,.136,.167,-.014,sign * .145]);
            parts.push({ ...rings(cloth, leg, 36, "open"), binding: "leg" },
                { ...rings(tint(cloth, 1.2), [[hem,width+.003,depth+.003,0,x],
                    [hem+.042,width+.006,depth+.007,0,x]], 36, "open"), binding: "leg" });
        }
    }
    // Overlap the blouse seam even on tops that end at the high waist.
    parts.push({ ...rings(tint(cloth, .78), [[1.91,.282,.224,.005], [1.97,.269,.206],
        [2.015,.248,.18]], 48, "open"), binding: "body" });
    for (const side of [-1, 1]) {
        parts.push({ ...ellipsoid(["#dcb574", [side*.043,1.96,.212], [.011,.011,.007]]), binding: "body" });
    }
    return parts;
}
