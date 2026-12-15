import { expect } from "bun:test";
import type { Vec3 } from "../../client/render/mesh";

/** Check each side of the foot independently, including the space under the instep. */
export function expectSole(foot: readonly Vec3[], flat: boolean, label: string) {
    const floor = (from: number, to: number) => Math.min(...foot
        .filter(([, , z]) => z >= from && z <= to).map(([, y]) => y));
    expect(floor(-.12, -.02), label).toBeCloseTo(0, 4);
    expect(floor(.12, .18), label).toBeCloseTo(0, 4);
    if (!flat) {
        const arch = floor(.022, .056);
        expect(arch, label).toBeGreaterThan(.035);
        expect(arch, label).toBeLessThan(.14);
        return;
    }
    const contact = foot.filter(([, y]) => Math.abs(y) < .0001);
    const mid = (Math.min(...contact.map(p => p[0])) + Math.max(...contact.map(p => p[0]))) / 2;
    for (const sign of [-1, 1]) {
        const edge = contact.filter(([x]) => sign * (x - mid) > 0).map(p => p[2]).sort((a, b) => a - b);
        expect(edge[0], label).toBeLessThan(-.07);
        expect(edge.at(-1), label).toBeGreaterThan(.16);
        for (let i = 1; i < edge.length; i++) expect(edge[i]! - edge[i - 1]!, label).toBeLessThan(.026);
    }
    expect(floor(.22, .26), label).toBeGreaterThan(.003);
    expect(floor(.22, .26), label).toBeLessThan(.018);
}
