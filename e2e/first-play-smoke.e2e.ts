import { test } from "./browser-test";
import { sampleFirstPlay } from "./first-play";

const trace = "retain-on-failure";
test.use({ trace });

test("Skip intro reaches a confirmed Willowbank crossing with tracing enabled", async ({ page, browser }) => {
    await sampleFirstPlay(page, browser.version(), trace);
});
