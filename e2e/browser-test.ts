import { test as base, type Page } from "@playwright/test";

export { expect } from "@playwright/test";

/** Observe room admission without intercepting requests or recording credentials. */
export function roomTraffic(page: Page) {
    const traffic = { reservations: 0, sockets: 0 };
    page.on("request", request => {
        if (request.method() === "POST" && new URL(request.url()).pathname === "/rooms") traffic.reservations++;
    });
    page.on("websocket", socket => {
        if (new URL(socket.url()).pathname === "/game") traffic.sockets++;
    });
    return traffic;
}

/** Match the primary test page's CPU rate on an additional Chromium page before navigation. */
export async function throttlePage(page: Page): Promise<void> {
    const setting = process.env.E2E_CPU_THROTTLE;
    if (setting === undefined) return;
    const rate = Number(setting);
    if (!Number.isFinite(rate) || rate < 1) {
        throw new Error("E2E_CPU_THROTTLE must be a finite number at least 1 (1 is unthrottled).");
    }
    if (rate === 1) return;
    await base.step(`Apply Chromium CPU throttle (${rate}×)`, async () => {
        const session = await page.context().newCDPSession(page);
        await session.send("Emulation.setCPUThrottlingRate", { rate });
    });
}

/** Apply optional CPU throttling before tests navigate, keeping the CDP session for the page's lifetime. */
export const test = base.extend({
    page: async ({ page }, use) => {
        await throttlePage(page);
        await use(page);
    },
});
