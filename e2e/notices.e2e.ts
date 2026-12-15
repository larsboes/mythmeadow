import { expect, test } from "./browser-test";
import { startFarmServer } from "./farm-server";
import { noticesPath } from "../src/server/build-browser";

test("the server publishes notices for every third-party source in the browser build", async ({ request }) => {
    const server = await startFarmServer();
    try {
        const response = await request.get(new URL(noticesPath.slice(1), server.url).href);
        expect(response.ok()).toBe(true);
        const text = await response.text();
        // Vite's report of bundled packages, then the supplements it does not list.
        for (const heading of ["## @dylanebert/shallot", "## typegpu", "## vite (module preload helpers)",
            "## rolldown (runtime helpers)", "## Box3D", "## Rust libraries", "## compiler_builtins", "## hashbrown", "## dlmalloc"]) {
            expect(text).toContain(heading);
        }
    } finally {
        await server.close();
    }
});
