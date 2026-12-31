import { measureFirstPlay } from "../scripts/benchmark-first-play";
import { traceReturns } from "../scripts/benchmark-returns";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { firstPlayDisplay } from "./first-play-display";

test.use({ ...firstPlayDisplay, trace: "off", reducedMotion: "no-preference" });

test("a warmed 3D walk reuses the district terrain meshes in both directions", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const walk = await traceReturns(page);
        await measureFirstPlay(page, farm.url, "skip");
        // One way back to warm up, then one leg each way. The unit test in src/tests/render/world3d-view.test.ts
        // proves the terrain cache; this proves it with the real mesh worker, scene and held keys.
        const legs = await walk({ legs: 3, sprint: false });
        // The first leg includes the first play, which meshes and dresses the districts around the farm.
        expect(legs[0]?.jobs.length, "the trace must see the first district work").toBeGreaterThan(0);
        // The first play walked down and the first return walked up, so both directions are warm before asserting
        // that no district terrain is meshed again. A district that re-enters the walking reach is dressed again by design: `residency.ts` releases its entities.
        for (const leg of legs.slice(-2)) {
            expect(leg.frames, "the held walk must draw frames").toBeGreaterThan(0);
            expect(leg.jobs.filter(job => job.endsWith(":mesh")), leg.tile).toEqual([]);
            expect(leg.corrections, leg.tile).toBe(0);
        }
    } finally {
        await farm.close();
    }
});
