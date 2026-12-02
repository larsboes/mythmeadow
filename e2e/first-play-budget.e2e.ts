import { test } from "./browser-test";
import { checkFirstPlayBudget } from "./first-play-budget";

const trace = "retain-on-failure";
test.use({ reducedMotion: "no-preference", trace });

test("Skip intro and the first Willowbank crossing stay within the performance budget", async ({ page, browser }) => {
    await checkFirstPlayBudget(page, browser.version(), trace);
});
