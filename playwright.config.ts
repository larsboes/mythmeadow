import { defineConfig } from "@playwright/test";

const firstPlayTests = /[/\\]first-play-(?:budget|trace-control)\.e2e\.ts$/;

export default defineConfig({
    testDir: "./e2e",
    testMatch: "**/*.e2e.ts",
    projects: [
        { name: "functional", testIgnore: firstPlayTests },
        { name: "first-play", testMatch: firstPlayTests },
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
