import type { Page } from "@playwright/test";
import { measureFirstPlay } from "../scripts/benchmark-first-play";
import { expect } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { firstPlayDisplay } from "./first-play-display";

/** Reproduce the confirmed first walk against a disposable production server. */
export async function sampleFirstPlay(page: Page, chromium: string, trace: "off" | "retain-on-failure") {
    const farm = await startFarmServer({ appRoot: process.env.FABLEFURROW_FIRST_PLAY_BUILD });
    try {
        const sample = await measureFirstPlay(page, farm.url, "skip");
        console.info("Skip intro performance:", JSON.stringify({ trace, chromium, ...sample }));
        expect(sample.devicePixelRatio, "first-play display density").toBe(firstPlayDisplay.deviceScaleFactor);
        return sample;
    } finally {
        await farm.close();
    }
}
