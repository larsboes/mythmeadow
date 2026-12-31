import { defineConfig } from "@playwright/test";
import { browserLaunch } from "./e2e/browser-launch";
import { firstPlayDisplay } from "./e2e/first-play-display";

/** Tests that open so many game pages that a parallel test beside them runs out of CPU. */
const crowdTests = /@crowd\b/;
const firstPlayTests = /[/\\]first-play-(?:budget|smoke)\.e2e\.ts$/;

export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.e2e.ts",
    globalSetup: "./e2e/global-setup.ts",
    projects: [
        // Each functional test owns a disposable server, port and save directory, so `--workers N` may split files.
        // Timing budgets stay in their own project; run them without other workers.
        { name: "functional", testIgnore: firstPlayTests, grepInvert: crowdTests, fullyParallel: true,
            use: { launchOptions: browserLaunch.functional } },
        { name: "crowd", testIgnore: firstPlayTests, grep: crowdTests, use: { launchOptions: browserLaunch.functional } },
        { name: "first-play", testMatch: firstPlayTests,
            use: { ...firstPlayDisplay, reducedMotion: "no-preference", launchOptions: browserLaunch.gpu } },
    ],
    forbidOnly: Boolean(process.env.CI),
    timeout: 45_000,
    expect: { timeout: 8_000 },
    workers: 1,
    reporter: "list",
    use: {
        browserName: "chromium",
        viewport: { width: 1280, height: 800 },
        reducedMotion: "reduce",
        actionTimeout: 8_000,
        navigationTimeout: 15_000,
        trace: "retain-on-failure",
    },
});
