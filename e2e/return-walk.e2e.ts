import { measureFirstPlay } from "../scripts/benchmark-first-play";
import { traceReturns } from "../scripts/benchmark-returns";
import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { firstPlayDisplay } from "./first-play-display";

test.use({ ...firstPlayDisplay, trace: "off", reducedMotion: "no-preference" });

test("a warmed GPU walk reuses the ground and cliff cuts in both directions", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        const walk = await traceReturns(page);
        await measureFirstPlay(page, farm.url, "skip");
        const legs = await walk({ legs: 4, zoom: false, sprint: false });
        expect(legs[0]?.textures).toBeGreaterThan(0);
        // Allow both directions to warm before asserting that no new district job starts.
        for (const leg of legs.slice(-2)) {
            expect(leg.draws, "the foreground must still draw on the GPU").toBeGreaterThan(0);
            expect(leg.camera?.samples, "the camera must move during the held walk").toBeGreaterThan(0);
            expect(leg.jobs, leg.tile).toEqual([]);
            expect(leg.textures, leg.tile).toBe(0);
            expect(leg.corrections, leg.tile).toBe(0);
        }
    } finally {
        await farm.close();
    }
});
