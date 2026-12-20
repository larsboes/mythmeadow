import { chromium } from "@playwright/test";
import { browserLaunch } from "../e2e/browser-launch";
import { startJob } from "./test-job";

startJob("background");
const browser = await chromium.launch(browserLaunch.gpu);
try {
    const page = await browser.newPage();
    // WebGPU needs a secure context. Serve a loopback page without starting the game.
    const url = "http://127.0.0.1/";
    await page.route(url, route => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
    await page.goto(url);
    const result = await page.evaluate(async () => {
        if (!navigator.gpu) return { requestAdapter: "navigator.gpu unavailable" };
        try {
            const adapter = await navigator.gpu.requestAdapter();
            if (!adapter) return { requestAdapter: null };
            return {
                requestAdapter: "GPUAdapter",
                isFallbackAdapter: adapter.info?.isFallbackAdapter ?? null,
                vendor: adapter.info?.vendor ?? null,
                architecture: adapter.info?.architecture ?? null,
            };
        } catch (error) {
            return { requestAdapter: "rejected", error: String(error) };
        }
    });
    console.log("WebGPU", JSON.stringify({ chromium: browser.version(), ...result }));
    if (result.isFallbackAdapter !== false) process.exitCode = 1;
} finally {
    await browser.close();
}
