import { expect, test } from "bun:test";
import type { SceneState } from "../../client/render/scene/projection";
import { worldRaster } from "../../client/render/scene/scenery";

const sprite = { canvas: {} as HTMLCanvasElement, left: 0, top: 0, width: 40, height: 60 };
const layer = { tile: [0, 0] as const, depth: 0, sprite, foliage: true };
const focus = { left: 10, top: 10, right: 30, bottom: 50, depth: 5 };

function drawnAlpha(depth: number | undefined, offsetX = 0) {
    const state = { seeThrough: focus } as unknown as SceneState;
    let alpha = -1;
    worldRaster(state, layer, offsetX, 0, depth).atlasPaint!({ add: (_image: unknown, _quad: unknown, value = 1) => { alpha = value; } } as never);
    return alpha;
}

test("a tree crown in front of the local player turns see-through", () => {
    expect(drawnAlpha(6)).toBeLessThan(1);
    // Behind the player, beside the player, or not foliage: fully opaque.
    expect(drawnAlpha(4)).toBe(1);
    expect(drawnAlpha(6, 100)).toBe(1);
    expect(drawnAlpha(undefined)).toBe(1);
});
