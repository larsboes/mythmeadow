import { smooth, type Vec3 } from "../mesh";
import type { AvatarFitting } from "./avatar-hair";

function offFace([x, y, z]: Vec3) {
    return 1 - (1 - smooth(.092, .150, Math.abs(x))) * smooth(.038, .120, z) * (1 - smooth(2.94, 3.01, y));
}

/** Copper highlights and dark grooves share one surface. A dye mask would pull them apart. */
export function hairEnvelope(point: Vec3, hairMask: number, fit: AvatarFitting) {
    if (fit.drapedHair) {
        const [x, y, z] = point;
        const outer = smooth(.075, .205, Math.hypot(x, Math.min(0, z)));
        const crown = smooth(fit.scalp - .14, fit.scalp + .06, y);
        return smooth(fit.neck - .28, fit.neck + .04, y) * (outer + (1 - outer) * crown) * offFace(point);
    }
    return fit.curlInset ? smooth(fit.neck - .012, fit.cut + .09, point[1]) * offFace(point) : hairMask;
}

/** Retract only the authored hair volume; the illustrated face, neck and original UVs survive a restyle. */
export function fitUnderlyingHair(point: Vec3, hairMask: number, fit: AvatarFitting, style: number): Vec3 {
    const [x, y, z] = point;
    const { neck, scalp } = fit;
    hairMask = hairEnvelope(point, hairMask, fit);
    // Never use the painted boundary between adjacent light and dark strands as a deformation seam.
    if (fit.drapedHair) {
        const pull = hairMask * (1 - smooth(neck, scalp + .04, y));
        const tuck = smooth(scalp + .02, scalp + .19, y);
        return [x * (1 - .30 * pull), y - .045 * tuck, z * (1 - .38 * pull)];
    }
    if (hairMask < .18 && y < scalp + .03 || y < 2.20) return point;
    const part = smooth(.18, .69, hairMask) * (fit.curlInset ? 1 : offFace(point));
    const long = style === 1 || style === 2 || style === 7 || style === 8;
    const neckWeight = 1 - smooth(neck + .015, neck + .15, y);
    const crownWeight = smooth(neck + .06, scalp + .08, y);
    const retract = neckWeight * (fit.curlInset ? .14 : long ? .42 : .64);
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