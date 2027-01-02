import { expect, test, throttlePage } from "./browser-test";
import { startFarmServer } from "./farm-server";

test("an invite join resumes when the tab becomes visible", async ({ page, context }) => {
    const farm = await startFarmServer();
    try {
        const host = await context.newPage();
        await throttlePage(host);
        await host.goto(farm.url);
        await host.getByRole("button", { name: /^Enter the Valley/ }).click();
        await host.getByRole("button", { name: "Create farm", exact: true }).click();
        await expect(host.locator("#place-name")).toHaveAttribute("data-tile", "0:3:4");
        await host.locator("#game-menu > summary").click();
        const code = (await host.locator("#room-code").innerText()).split(": ")[1];
        expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/u);

        await page.goto(`${farm.url}?room=${code}`);
        await page.getByRole("button", { name: /^Choose your character to join/ }).click();
        await page.evaluate(() => {
            let hidden = false;
            const setHidden = (value: boolean) => {
                hidden = value;
                document.dispatchEvent(new Event("visibilitychange"));
            };
            Object.defineProperties(document, {
                hidden: { get: () => hidden },
                visibilityState: { get: () => hidden ? "hidden" : "visible" },
            });
            document.querySelector("#create")!.addEventListener("click", () => queueMicrotask(() => setHidden(true)), { once: true });
            document.addEventListener("test:show-tab", () => setHidden(false), { once: true });

            // Headless Chromium keeps drawing; model a hidden tab that stops delivering frames.
            const requestFrame = window.requestAnimationFrame.bind(window);
            window.requestAnimationFrame = (callback) => requestFrame(function draw(now) {
                if (hidden) document.addEventListener("visibilitychange", () => requestFrame(draw), { once: true });
                else callback(now);
            });
        });
        let sockets = 0;
        let received = 0;
        let closed = 0;
        page.on("websocket", (socket) => {
            if (new URL(socket.url()).pathname !== "/game") return;
            sockets++;
            socket.on("framereceived", () => received++);
            socket.on("close", () => closed++);
        });
        await page.getByRole("button", { name: "Join farm", exact: true }).click();
        await expect.poll(() => received).toBeGreaterThan(0);
        const hiddenForMs = 10_500; // Cross the foreground admission deadline while frames are paused.
        await new Promise((resolve) => setTimeout(resolve, hiddenForMs));
        const beforeShowing = await page.evaluate(() => {
            const state = { hidden: document.hidden, status: document.querySelector("#status")!.textContent,
                joined: performance.getEntriesByName("mythmeadow:joined").length };
            document.dispatchEvent(new Event("test:show-tab"));
            return state;
        });
        console.info("Hidden invite before foregrounding:", { hiddenForMs, sockets, received, closed, ...beforeShowing });
        expect(beforeShowing).toMatchObject({ hidden: true, joined: 0 });
        await expect(page.locator("#place-name")).toHaveAttribute("data-tile", /^0:/);
        expect(beforeShowing.status).toBe("Joining the farm…");
        expect(closed).toBe(0);
        expect(sockets).toBe(1);
        expect(await page.evaluate(() => performance.getEntriesByName("mythmeadow:joined").length)).toBe(1);
    } finally {
        await farm.close();
    }
});

test("an unresponsive room still times out while the tab is visible", async ({ page }) => {
    const farm = await startFarmServer();
    try {
        let sockets = 0;
        await page.routeWebSocket(/\/game\?/u, () => { sockets++; }); // Opens, but never sends a room snapshot.
        await page.clock.install();
        await page.goto(`${farm.url}?room=0123456789`);
        await page.getByRole("button", { name: /^Choose your character to join/ }).click();
        await page.getByRole("button", { name: "Join farm", exact: true }).click();
        await expect(page.locator("#status")).toHaveText("Joining the farm…");
        await expect.poll(() => sockets).toBe(1);
        // The deadline is 10 s. Stop short of it first, so a shorter deadline fails the test.
        await page.clock.fastForward(8_000);
        await expect(page.locator("#status")).toHaveText("Joining the farm…");
        await page.clock.fastForward(2_000);
        await expect(page.locator("#status")).toHaveText("Could not reach the room server. Please try again.");
        expect(sockets).toBe(1);
        await expect(page.getByRole("button", { name: "Join farm", exact: true })).toBeEnabled();
    } finally {
        await farm.close();
    }
});
