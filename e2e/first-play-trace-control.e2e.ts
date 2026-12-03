import { test } from "./browser-test";
import { checkFirstPlayBudget } from "./first-play-budget";

const trace = "off";
test.use({ reducedMotion: "no-preference", trace });

test("the first-play budget under the same workload without Playwright tracing", async ({ page, browser }) => {
    await checkFirstPlayBudget(page, browser.version(), trace);
});
