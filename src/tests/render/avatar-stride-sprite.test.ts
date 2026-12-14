import { expect, test } from "bun:test";
import { characters, collectionWardrobe, defaultWardrobe, styleCollections } from "../../domain/characters";
import { bakeAvatarSprite, spriteHeight, spriteLook, spriteWidth, type SpriteContacts } from "../../client/render/avatar/avatar-bake";
import { gaitContactTravel, gaitFrame, gaitFrames, gaitPose, gaitRiseWeight, type Gait } from "../../client/render/avatar/avatar-gait";
import { signatureFor, spriteFrame } from "../../client/render/avatar/avatar-signatures";
import { avatarSpriteBox, paintStrideSprite } from "../../client/render/avatar/avatar-stride-sprite";
import { localAvatarSize } from "../../client/render/scene/avatar-actor";
import { DEFAULT_ZOOM } from "../../client/render/scene/camera";
import { headings, projectedHeading, type Heading } from "../../client/render/scene/heading";
import { LEVEL_HEIGHT } from "../../client/render/scene/projection";
import { createTestRasterContext } from "./raster-fixture";

const zoom = DEFAULT_ZOOM;
type Box = ReturnType<typeof avatarSpriteBox>;
const sprite = { width: spriteWidth, height: spriteHeight } as HTMLCanvasElement;
const gaits = ["walk", "run"] as const;
const n = gaitFrames.length;
const looks = [
    { name: "Kit", preset: "polka-evening" },
    { name: "Mira", preset: undefined },
] as const;
type Point = readonly [number, number];
type Pair = { head: number; slip: number };

/** Record where a point in the baked bitmap lands after the real Canvas draw calls. */
function spriteDraw(box: Box, gait: Gait, direction: Heading, phase: number, contacts: SpriteContacts, weight = 1, rise = 0,
    useSink = false,
) {
    type Affine = (x: number, y: number) => Point;
    const identity: Affine = (x, y) => [x, y];
    let transform = identity;
    const stack: Affine[] = [];
    const bands: { from: number; to: number; project: Affine }[] = [];
    const canvas = {
        save() { stack.push(transform); },
        restore() { transform = stack.pop()!; },
        transform(a: number, b: number, c: number, d: number, e: number, f: number) {
            const previous = transform;
            transform = (x, y) => previous(a * x + c * y + e, b * x + d * y + f);
        },
        drawImage(image: HTMLCanvasElement | ImageBitmap,
            ...args: [number, number, number, number] | [number, number, number, number, number, number, number, number]
        ) {
            expect(image).toBe(sprite);
            const [sx, sy, sw, sh, dx, dy, dw, dh] = args.length === 4
                ? [0, 0, spriteWidth, spriteHeight, ...args] as const : args;
            const apply = transform;
            bands.push({ from: sy, to: sy + sh, project: (x, y) => apply(
                dx + (x - sx) / sw * dw, dy + (y - sy) / sh * dh,
            ) });
        },
    };
    paintStrideSprite(canvas as unknown as CanvasRenderingContext2D, sprite, box, direction,
        { gait, phase, weight, prefetch: true, rise }, contacts, useSink ? (image, x, y, w, h, _alpha, rows) => {
            const [from, to] = rows ?? [0, spriteHeight];
            canvas.drawImage(image, 0, from, spriteWidth, to - from, x, y, w, h);
        } : undefined);
    expect(transform).toBe(identity);
    // A heel landmark can lie beyond the raster edge in an extreme pose. Track the
    // projected contact point there too, using the outermost band's transform.
    return ([x, y]: Point) => bands.findLast(({ from, to }) => {
        const row = Math.max(0, Math.min(spriteHeight - 1e-9, y));
        return row >= from && row < to;
    })!.project(x, y);
}

function groundPoint(draw: (p: Point) => Point, contacts: SpriteContacts, gait: Gait, direction: Heading, phase: number) {
    const [x, y] = contacts.heels[phase < .5 ? 0 : 1];
    const [hx, hy] = draw(sourcePoint([x, y]));
    const [dx, dy] = projectedHeading(direction);
    const travel = gaitContactTravel(gait, phase);
    return [hx + dx * travel, hy + dy * travel] as const;
}

const sourcePoint = ([x, y]: Point): Point => [(x + .5) * spriteWidth, (y + .5) * spriteHeight];

async function bakeCycle(appearance: number, style: typeof defaultWardrobe, gait: Gait, direction: Heading) {
    const look = spriteLook(appearance, style);
    const { ctx, readOutput } = createTestRasterContext(spriteWidth, spriteHeight);
    const samples = [];
    for (const frame of gaitFrames) {
        const pose = gaitPose(gait, frame);
        // Texture dyes do not change the projected mesh or its contacts.
        const contacts = await bakeAvatarSprite(ctx, { key: `${look}:${direction}:${pose}`, look, appearance, style, direction, pose },
            async () => undefined);
        const pixels = readOutput()!.data;
        let first = 3;
        while (first < pixels.length && !pixels[first]) first += 4;
        expect(first).toBeLessThan(pixels.length);
        expect(contacts).toBeDefined();
        const head = [((first - 3) / 4 % spriteWidth) + .5, Math.floor((first - 3) / 4 / spriteWidth) + .5] as const;
        samples.push({ contacts: contacts!, head });
    }
    return samples;
}

// Each case rasterizes a full stride at Storybook zoom. CI runners take about 3x the local time,
// so the default 5 s test timeout cut these off on 2026-12-14. The timeout is not a budget.
const GAIT_RENDER_TIMEOUT_MS = 20_000;

for (const look of looks) test(`${look.name} gait keeps the head upright and the support heel planted at Storybook zoom`, async () => {
    const index = characters.findIndex(character => character.name === look.name);
    const collection = styleCollections.find(preset => preset.id === look.preset);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(collection?.id).toBe(look.preset);
    const style = collection ? collectionWardrobe(collection, index) : defaultWardrobe;
    const box = avatarSpriteBox(0, 0, localAvatarSize, spriteFrame(signatureFor(index, style)!).padding);
    const unwarped = ([x, y]: Point): Point => [box[0] + x / spriteWidth * box[2], box[1] + y / spriteHeight * box[3]];
    const report: { phase: string; headings: Pair[] }[] = [];
    type Cycle = Awaited<ReturnType<typeof bakeCycle>>;
    const cyclesByGait = new Map<Gait, Cycle[]>();
    for (const gait of gaits) {
        // The bake reuses scratch pixel buffers. Finish each before starting the next.
        const cycles: Cycle[] = [];
        for (const direction of headings) cycles.push(await bakeCycle(index, style, gait, direction));
        cyclesByGait.set(gait, cycles);
        for (const frame of gaitFrames) {
            const phase = frame / n;
            // Measure the outgoing heel just before handoff, not the distance between two different feet.
            const next = (frame + 1) / n - ((frame + 1) % (n / 2) === 0 ? 1e-9 : 0);
            const metrics = headings.map(direction => {
                const cycle = cycles[direction]!;
                const { contacts, head } = cycle[gaitFrame(phase)]!;
                const nextContacts = cycle[gaitFrame(next)]!.contacts;
                const draw = spriteDraw(box, gait, direction, phase, contacts);
                const from = groundPoint(draw, contacts, gait, direction, phase);
                const to = groundPoint(spriteDraw(box, gait, direction, next, nextContacts), nextContacts, gait, direction, next);
                if (process.env.AVATAR_CONTACT_REPORT === "1" && gait === "walk" && frame === 6 && direction === 0) {
                    const heel = sourcePoint(contacts.heels[1]);
                    const [x, y] = draw(heel);
                    const [beforeX, beforeY] = unwarped(heel);
                    console.log(`${look.name} warm walk-6 S heel correction (px): ${((x - beforeX) * zoom).toFixed(2)}, ${((y - beforeY) * zoom).toFixed(2)}`);
                }
                return { head: (draw(head)[0] - unwarped(head)[0]) * zoom,
                    slip: Math.hypot(to[0] - from[0], to[1] - from[1]) * zoom };
            });
            report.push({ phase: gaitPose(gait, frame), headings: metrics });
        }
    }
    if (process.env.AVATAR_CONTACT_REPORT === "1") {
        console.log(`${look.name}: ${report.length * headings.length} phase/heading pairs at Storybook zoom ${zoom}; head dx / heel slip (px)`);
        console.log("| Phase | S | E | N | W |\n|---|---:|---:|---:|---:|");
        for (const row of report) console.log(`| ${row.phase} | ${row.headings.map(({ head, slip }) =>
            `${head.toFixed(2)} / ${slip.toFixed(2)}`).join(" | ")} |`);
    }
    const peak = Math.max(...report.flatMap(row => row.headings.map(({ head }) => Math.abs(head))));
    expect(peak).toBeLessThanOrEqual(3);
    for (const row of report) for (const { slip } of row.headings) expect(slip).toBeCloseTo(0, 8);

    let samples = 0;
    for (const [gait, cycles] of cyclesByGait) for (const direction of headings) {
        const [stepX, stepY] = projectedHeading(direction);
        const cycle = cycles[direction]!;
        for (const frame of gaitFrames) for (const offset of [0, .25, .75]) {
            const phase = (frame + offset) / n;
            const foot = phase < .5 ? 0 : 1;
            const traveled = gaitContactTravel(gait, phase);
            // Include both adjacent bakes to cover correction when the target sprite is still queued.
            for (const neighbor of [-1, 0, 1]) {
                const { head, contacts } = cycle[(gaitFrame(phase) + neighbor + n) % n]!;
                const heel = sourcePoint(contacts.heels[foot]);
                const [hx, hy] = unwarped(heel);
                const [sx, sy] = unwarped(sourcePoint(contacts.starts[foot]));
                for (const [weight, rise] of [[1, 0], [.5, LEVEL_HEIGHT], [1, -LEVEL_HEIGHT]] as const) {
                    const expected = [hx + weight * (sx - hx - stepX * traveled),
                        hy + weight * (sy - hy - stepY * traveled + rise * gaitRiseWeight(phase))];
                    for (const useSink of [false, true]) {
                        const draw = spriteDraw(box, gait, direction, phase, contacts, weight, rise, useSink);
                        const [x, y] = draw(heel);
                        expect(x).toBeCloseTo(expected[0]!, 8);
                        expect(y).toBeCloseTo(expected[1]!, 8);
                        expect(Math.abs(draw(head)[0] - unwarped(head)[0]) * zoom).toBeLessThanOrEqual(3);
                        expect(draw([0, spriteHeight])[1], `${gait}, heading ${direction}, phase ${phase}, neighbor ${neighbor}, weight ${weight}, rise ${rise}`)
                            .toBeGreaterThan(draw([0, .75 * spriteHeight])[1]);
                        samples++;
                    }
                }
            }
        }
    }
    if (process.env.AVATAR_CONTACT_REPORT === "1") console.log(`${look.name}: ${samples} Canvas/sink checks with exact and adjacent bakes, including elevation and partial weight.`);
}, GAIT_RENDER_TIMEOUT_MS);
