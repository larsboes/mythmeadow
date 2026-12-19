import type { SpriteContacts } from "./avatar-bake";
import { gaitContactTravel, gaitRiseWeight, type Gait } from "./avatar-gait";
import { projectedHeading, type Heading } from "../scene/heading";
import type { SpriteRows } from "../sprite-pixels";

type Sprite = HTMLCanvasElement | ImageBitmap;
export type AvatarSpriteSink = (sprite: Sprite, x: number, y: number, width: number, height: number, alpha: number,
    rows?: SpriteRows) => void;
export type Stride = { gait: Gait; phase: number; prefetch: boolean; weight: number; rise: number };
type AvatarSpriteBox = readonly [left: number, top: number, width: number, height: number];

/** Place the raster relative to the avatar's ground origin. Each look's sprite framing already includes its clearance. */
export function avatarSpriteBox(x: number, y: number, size: number): AvatarSpriteBox {
    const height = size;
    const width = height * .94;
    return [x - width / 2, y - size * .38 - height / 2, width, height];
}

/** Paint the selected pose with its supporting heel corrected for travel. */
export function paintStrideSprite(ctx: CanvasRenderingContext2D, image: Sprite, box: AvatarSpriteBox,
    direction: Heading, stride?: Stride, contacts?: SpriteContacts, emit?: AvatarSpriteSink,
) {
    const [left, top, width, size] = box;
    if (!stride || !contacts || stride.weight <= 0) {
        if (emit) emit(image, left, top, width, size, 1);
        else ctx.drawImage(image, left, top, width, size);
        return;
    }

    const foot = stride.phase < .5 ? 0 : 1;
    const [startX, startY] = contacts.starts[foot];
    const [heelX, heelY] = contacts.heels[foot];
    const [stepX, stepY] = projectedHeading(direction);
    const traveled = gaitContactTravel(stride.gait, stride.phase);
    const rise = stride.rise * gaitRiseWeight(stride.phase);
    // The projected hips sit near the middle of the bitmap. Both bands share this
    // edge, but only the lower band bends to put the heel at its contact point.
    const split = Math.floor(image.height / 2);
    const upper = size * split / image.height;
    const pin = top + upper;
    const depth = Math.max(1, (.5 + heelY) * size - upper);
    const dx = ((startX - heelX) * width - stepX * traveled) * stride.weight;
    const dy = ((startY - heelY) * size - stepY * traveled + rise) * stride.weight;
    const shear = dx / depth;
    // On a steep descent, move the excess correction into a vertical shift. Keep
    // at least half the lower band's height instead of flattening or flipping it.
    const minLowerScale = .5;
    const bodyShift = Math.min(0, dy + (1 - minLowerScale) * depth);
    const stretch = (dy - bodyShift) / depth;

    const drawBand = (from: number, to: number, shift = 0) => {
        const y = top + size * from / image.height + shift;
        const height = size * (to - from) / image.height;
        if (emit) emit(image, left, y, width, height, 1, [from, to]);
        else ctx.drawImage(image, 0, from, image.width, to - from, left, y, width, height);
    };
    // Canvas antialiases each blit's edge independently. Extend the lower band
    // under the upper one so the scenery cannot show through the join.
    const canvasBleedRows = 2;
    ctx.save();
    try {
        ctx.transform(1, 0, shear, 1 + stretch, -shear * pin, bodyShift - stretch * pin);
        drawBand(emit ? split : split - canvasBleedRows, image.height);
    } finally {
        ctx.restore();
    }
    drawBand(0, split, bodyShift);
}
