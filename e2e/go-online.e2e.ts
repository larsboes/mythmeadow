import type { BrowserContext, Page } from "@playwright/test";
import { characters, defaultWardrobe, encodeWardrobe } from "../src/domain/characters";
import { isNearCrop, SPAWN_TILES, Zone } from "../src/domain/map";
import { expect, roomTraffic, slowFrames, test, throttlePage } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { waitForTile } from "./map-route";

const menu = (page: Page) => page.locator("#game-menu > summary");
const goOnline = (page: Page) => page.getByRole("button", { name: "Go online", exact: true });
const roomCode = (page: Page) => page.locator("#room-code");
const harvest = (page: Page) => page.getByRole("button", { name: "Harvest", exact: true });

async function startSolo(page: Page, url: string) {
    await page.goto(`${url}?solo=1`);
    const skip = page.getByRole("button", { name: "Skip intro" });
    if (await skip.isVisible()) await skip.click();
    await page.getByRole("button", { name: /^Enter the Valley/ }).click();
    await page.getByRole("button", { name: "Create farm", exact: true }).click();
    await expect(menu(page)).toBeVisible();
}

async function submitCode(page: Page, code: string) {
    await page.getByRole("textbox", { name: "Room code" }).fill(code);
    await page.getByRole("button", { name: "Join by code" }).click();
}

test("a solo owner goes online without reloading, five friends join by code, and a seventh is refused", { tag: "@crowd" }, async ({ page, browser }, info) => {
    // Seven full game pages: 8 s on a fast Mac, 42–48 s on CI's shared vCPUs (2026-11-28), right at
    // the 45 s default. Slow triples the limit; the assertions are unchanged.
    test.slow();
    expect(SPAWN_TILES).toHaveLength(6);
    const server = await startFarmServer();
    const guests: BrowserContext[] = [];
    const farmers = [page];
    try {
        await startSolo(page, server.url);
        const owner = await page.locator("#model-name").textContent();
        await page.keyboard.press("ArrowDown");
        await page.keyboard.down("ArrowRight");
        try { await expect(harvest(page)).toBeEnabled(); }
        finally { await page.keyboard.up("ArrowRight"); }
        await harvest(page).click();
        await expect(page.locator("#inventory")).toHaveText("1");
        await page.keyboard.press("ArrowUp");
        const ownerTile = { zone: Zone.Farm, x: 5, z: 4 };
        await waitForTile(page, ownerTile, 2500);

        const joinCount = () => page.evaluate(() => performance.getEntriesByName("mythmeadow:joined").length);
        expect(await joinCount()).toBe(1);
        await menu(page).click();
        await goOnline(page).click();
        await expect(roomCode(page)).toHaveText(/^Room code: [A-Z0-9]+$/);
        expect(await joinCount()).toBe(2); // Both sessions ran in the same document.
        await waitForTile(page, ownerTile, 2500);
        await expect(page.locator("#inventory")).toHaveText("1");
        const code = (await roomCode(page).innerText()).split(": ")[1]!;
        await menu(page).click();

        for (let seat = 1; seat <= SPAWN_TILES.length; seat++) {
            const context = await browser.newContext({ reducedMotion: "reduce" });
            guests.push(context);
            const friend = await context.newPage();
            await throttlePage(friend);
            // Six farms at full frame rate would leave the seventh page waiting for the GPU process.
            if (SPAWN_TILES[seat]) await slowFrames(friend);
            await friend.addInitScript(({ appearance, style }) => {
                localStorage.setItem("mythmeadow:wardrobe", JSON.stringify({ appearance, style }));
            }, { appearance: seat % characters.length, style: encodeWardrobe(defaultWardrobe) });
            await friend.goto(server.url);
            if (seat === 1) {
                await friend.screenshot({ path: info.outputPath("join-by-code.png") });
                await submitCode(friend, "NOTAROOM00");
                await expect(friend.locator("#status")).toContainText("No farm found for that room code.");
            }
            await submitCode(friend, ` ${code.toLowerCase()} `);
            const spawn = SPAWN_TILES[seat];
            if (!spawn) {
                await expect(friend.locator("#status")).toContainText("That farm is full.");
                await expect(friend.getByRole("button", { name: "Join by code" })).toBeEnabled();
                continue;
            }
            await waitForTile(friend, { zone: Zone.Farm, x: spawn[0], z: spawn[1] }, 8000);
            // The next page loads only after this one has built its 3D world. Builds share one GPU process.
            await expect(friend.locator(".farm-render")).toHaveAttribute("data-world", "3d", { timeout: 15_000 });
            farmers.push(friend);
            if (seat === 1) {
                await friend.getByRole("button", { name: "Valley map", exact: true }).click();
                await expect(friend.locator(`.map-player-pin[title="${owner}"]`)).toHaveCount(1);
                await friend.getByRole("button", { name: "Close map" }).click();
            }
            if (isNearCrop(spawn[0], spawn[1])) {
                // This spawn is beside the main crop. The solo harvest came across, not its inventory.
                await expect(harvest(friend)).toBeHidden();
                await expect(friend.locator("#inventory")).toHaveText("0");
            }
        }

        // Move each farmer out of the spawn cluster so each sprite and nameplate is visible.
        const steps = [
            ["ArrowRight", 1, 0], ["ArrowUp", 0, -1], ["ArrowDown", 0, 1],
            ["ArrowLeft", -1, 0], ["ArrowDown", 0, 1], ["ArrowDown", 0, 1],
        ] as const;
        for (const [seat, farmer] of farmers.entries()) {
            const [key, dx, dz] = steps[seat]!;
            const [x, z] = seat === 0 ? [ownerTile.x, ownerTile.z] : SPAWN_TILES[seat]!;
            await farmer.keyboard.press(key);
            await waitForTile(farmer, { zone: Zone.Farm, x: x + dx, z: z + dz }, 2500);
        }
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        await expect(page.locator(".map-player-pin")).toHaveCount(SPAWN_TILES.length);
        // The playable cast can outnumber the seats. The rejected guest must not get a pin.
        const expected = farmers.map((_, seat) => seat ? characters[seat % characters.length]!.name : "You");
        await expect.poll(() => page.locator(".map-player-pin").evaluateAll(pins =>
            pins.map(pin => pin.getAttribute("title")).sort())).toEqual(expected.sort());
        await page.getByRole("button", { name: "Close map" }).click();
        await page.screenshot({ path: info.outputPath("six-on-the-farm.png") });
    } finally {
        await Promise.all(guests.map((context) => context.close()));
        await server.close();
    }
});

// Two farms in one browser and a test beside them can hold a click for seconds, so this test runs alone.
test("LAN mode invites over the LAN address; a localhost guest plays and a plain-HTTP guest gets the HTTPS hint", { tag: "@crowd" }, async ({ page, browser }) => {
    const address = process.env.E2E_LAN_ADDRESS || undefined;
    const server = await startFarmServer({ lan: { address } });
    const context = await browser.newContext({ reducedMotion: "reduce" });
    try {
        if (!server.lanUrl) throw new Error("LAN server did not advertise an invite address.");
        const advertised = new URL(server.lanUrl);
        expect(advertised.origin).not.toBe(new URL(server.url).origin);
        if (address) expect(advertised.hostname).toBe(address);
        await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
            value: { writeText: async (value: string) => sessionStorage.setItem("test:invite", value) },
        }));
        await startSolo(page, server.url);
        await expect(page.locator('meta[name="mythmeadow-lan-address"]')).toHaveAttribute("content", advertised.hostname);
        await page.getByRole("button", { name: "Valley map", exact: true }).click();
        const ownerMap = page.getByRole("dialog", { name: "Valley map" });
        const soloBoard = await ownerMap.locator(".valley-map-board").elementHandle();
        await ownerMap.getByRole("button", { name: "Close map" }).click();
        await menu(page).click();
        await goOnline(page).click();
        await expect(roomCode(page)).toHaveText(/^Room code: [A-Z0-9]+$/);
        await page.getByRole("button", { name: "Copy invite", exact: true }).click();
        const copied = await page.evaluate(() => sessionStorage.getItem("test:invite"));
        if (!copied) throw new Error("Copy invite did not supply a URL.");
        const invite = new URL(copied);
        expect(invite.origin).toBe(advertised.origin);
        expect(invite.searchParams.has("solo")).toBe(false);

        const friend = await context.newPage();
        await throttlePage(friend);
        await friend.goto(new URL(invite.pathname + invite.search + invite.hash, server.url).href);
        await friend.getByRole("button", { name: /^Choose your character to join/ }).click();
        await friend.getByRole("button", { name: "Join farm", exact: true }).click();
        await friend.getByRole("button", { name: "Valley map", exact: true }).click();
        await expect(friend.locator(".map-player-pin")).toHaveCount(2);

        const map = friend.locator("#valley-map");
        const board = await map.locator(".valley-map-board").elementHandle();
        const home = map.getByRole("button", { name: /^Home Farm/ });
        await home.focus();
        const ownerPin = map.locator(".map-player-pin:not(.is-self)");
        const before = await ownerPin.evaluate((pin) => pin.style.getPropertyValue("--py"));
        await page.keyboard.press("ArrowDown");
        await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 }, 2500);
        await expect(ownerPin).not.toHaveCSS("--py", before);
        await expect(home).toBeFocused();
        expect(await board.evaluate((element) => element.isConnected)).toBe(true);

        await map.getByRole("button", { name: /^Willowbank/ }).click();
        const walk = map.getByRole("button", { name: "Walk there" });
        await walk.focus();
        await expect(walk).toBeFocused();
        await page.keyboard.press("m");
        await expect(ownerMap.locator(".map-player-pin")).toHaveCount(2);
        expect(await soloBoard.evaluate((element) => element.isConnected)).toBe(true);
        await expect(ownerMap.getByRole("button", { name: /^Home Farm/ })).toBeFocused();
        await ownerMap.getByRole("button", { name: /^Willowbank/ }).click();
        await ownerMap.getByRole("button", { name: /^Ping Willowbank/ }).click();
        const detail = map.locator(".valley-map-detail-head");
        await expect(detail).toContainText("Ping:");
        await expect(detail).not.toContainText("Ping: you");
        await expect(walk).toBeFocused();

        const ping = map.getByRole("button", { name: /^Ping Willowbank/ });
        await friend.keyboard.press("Tab");
        await expect(ping).toBeFocused();
        await friend.keyboard.press("Enter");
        await expect(detail).toContainText(/Ping: (?:[^·]*, )?you\b/);
        await expect(ping).toBeFocused();
        await friend.keyboard.press("Shift+Tab");
        await expect(walk).toBeFocused();
        expect(await board.evaluate((element) => element.isConnected)).toBe(true);

        // Browsers offer WebGPU only on secure addresses, so the plain-HTTP invite cannot run the 3D world.
        const lanGuest = await context.newPage();
        const traffic = roomTraffic(lanGuest);
        await lanGuest.goto(invite.href);
        await lanGuest.getByRole("button", { name: /^Choose your character to join/ }).click();
        await lanGuest.getByRole("button", { name: "Join farm", exact: true }).click();
        await expect(lanGuest.getByRole("heading", { name: "This browser can’t run Mythmeadow" })).toBeFocused();
        await expect(lanGuest.locator("#world-insecure")).toContainText("Open the game over HTTPS or on localhost");
        expect(traffic).toEqual({ reservations: 0, sockets: 0 });
        await expect(ownerMap.locator(".map-player-pin")).toHaveCount(2);
    } finally {
        await context.close();
        await server.close();
    }
});

test("Go online reports the server's room cap and leaves the solo farm playable", async ({ page, request }) => {
    const server = await startFarmServer({ maxRooms: 1 });
    try {
        const reservation = await request.post(new URL("/rooms", server.url).href);
        expect(reservation.status()).toBe(201);
        await startSolo(page, server.url);
        await menu(page).click();
        const refusal = page.waitForResponse((response) => new URL(response.url()).pathname === "/rooms");
        await goOnline(page).click();
        const response = await refusal;
        expect(response.status()).toBe(503);
        expect(await response.json()).toEqual({ error: "server-full" });
        await expect(page.locator("#status")).toContainText("Still playing solo. The server is full (room limit reached).");
        await expect(goOnline(page)).toBeEnabled();
        await page.keyboard.press("ArrowDown");
        await waitForTile(page, { zone: Zone.Farm, x: 3, z: 5 }, 2500);
    } finally {
        await server.close();
    }
});
