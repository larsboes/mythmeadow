import { expect, test } from "bun:test";
import { createAtlasSlots } from "../../client/render/scene/atlas-slots";

const sprite = () => ({});

test("small sprites share one layer in the smallest cell that holds them", () => {
    const slots = createAtlasSlots(192, 4, [48, 96, 192]);
    slots.nextFrame();
    const placed = Array.from({ length: 16 }, () => slots.claim(sprite(), 40, 30)!);
    expect(new Set(placed.map(({ layer }) => layer))).toEqual(new Set([0]));
    expect(new Set(placed.map(({ x, y }) => `${x},${y}`)).size).toBe(16);
    expect(placed.every(({ x, y }) => x % 48 === 0 && y % 48 === 0 && x < 192 && y < 192)).toBe(true);
    expect(slots.claim(sprite(), 90, 96)!.layer).toBe(1);
    expect(slots.claim(sprite(), 97, 10)!.layer).toBe(2);
    expect(slots.usage()).toEqual({ layers: 3, cells: 18 });
});

test("a placed sprite is reused without another upload", () => {
    const slots = createAtlasSlots(192, 2, [96, 192]);
    const key = sprite();
    slots.nextFrame();
    const first = slots.claim(key, 80, 80)!;
    slots.nextFrame();
    const again = slots.claim(key, 80, 80)!;
    expect(first.upload).toBe(true);
    expect(again).toEqual({ ...first, upload: false, evicted: false });
});

test("a full atlas reuses the least recently used cell, never one used in this frame", () => {
    const slots = createAtlasSlots(192, 1, [96, 192]);
    const keys = Array.from({ length: 4 }, sprite);
    slots.nextFrame();
    for (const key of keys) slots.claim(key, 96, 96);
    slots.nextFrame();
    for (const key of keys.slice(1)) slots.claim(key, 96, 96);
    const fifth = slots.claim(sprite(), 96, 96)!;
    expect(fifth.evicted).toBe(true);
    expect(fifth.x === 0 && fifth.y === 0).toBe(true);
    expect(slots.claim(keys[0]!, 96, 96)).toBeUndefined();
});

test("a whole idle layer changes cell size when its own size has no idle cell", () => {
    const slots = createAtlasSlots(192, 2, [96, 192]);
    const large = sprite(), small = sprite();
    slots.nextFrame();
    slots.claim(large, 150, 150);
    slots.claim(small, 50, 50);
    slots.nextFrame();
    slots.claim(large, 150, 150);
    expect(slots.claim(sprite(), 180, 100)).toMatchObject({ layer: 1, x: 0, y: 0, upload: true, evicted: true });
    // The small sprite lost its cell with the layer and must be uploaded again.
    slots.nextFrame();
    expect(slots.claim(small, 50, 50)!.upload).toBe(true);
});
