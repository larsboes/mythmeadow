import { smooth, type Vec3 } from "../mesh";
import type { AvatarFitting } from "./avatar-hair";

/** Retract only the authored hair volume; the illustrated face, neck and original UVs survive a restyle. */
export function fitUnderlyingHair(point: Vec3, hairMask: number, { neck, scalp }: AvatarFitting, style: number): Vec3 {
    const [x, y, z] = point;
    if (hairMask < .18 && y < scalp + .03 || y < 2.20) return point;
    // Protect the front face so retraction never pulls hairline vertices into cheeks or jaw.
    const face = (1 - smooth(.092, .150, Math.abs(x))) * smooth(.038, .120, z) * (1 - smooth(2.94, 3.01, y));
    const part = smooth(.18, .69, hairMask) * (1 - face);
    const long = style === 1 || style === 2 || style === 7 || style === 8;
    const neckWeight = 1 - smooth(neck + .015, neck + .15, y);
    const crownWeight = smooth(neck + .06, scalp + .08, y);
    const retract = neckWeight * (long ? .42 : .64);
    const profile = long ? .047 : style === 11 ? .18 : .14;
    const hardBack = smooth(.06, .22, -z);
    // The last crown band is entirely hair, including highlight pixels with a weaker paint mask.
    const crown = Math.max(part, smooth(scalp + .03, scalp + .075, y));
    return [
        x * (1 - part * retract - crown * crownWeight * profile),
        y - crown * (y - (scalp + .02)) * smooth(scalp + .015, scalp + .167, y) * (long ? .30 : .49),
        z * (1 - part * retract * (.8 + hardBack * .2) - crown * crownWeight * profile),
    ];
}