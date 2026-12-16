import { resolve } from "node:path";
import typegpu from "unplugin-typegpu/vite";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "../..");
const roomPort = Number(process.env.MYTHMEADOW_DEV_ROOM_PORT ?? 3012);
const webPort = Number(process.env.PORT ?? 3010);
const target = `http://127.0.0.1:${roomPort}`;
const web = await createServer({
    root,
    configFile: false,
    // Shallot's shaders need the TypeGPU transform; the build adds it through `browserPlugins`.
    plugins: [typegpu({})],
    worker: { format: "es", plugins: () => [typegpu({})] },
    optimizeDeps: { noDiscovery: true },
    server: {
        host: "127.0.0.1",
        port: webPort,
        // Review galleries and browser reports can contain thousands of files.
        // Never poll them or reload a running farm when a capture finishes.
        watch: {
            ignored: ["**/avatar-review/**", "**/test-results/**", "**/playwright-report/**", "**/dist/**"],
        },
        proxy: {
            "/api": { target },
            "/rooms": { target },
            "/game": { target, ws: true },
        },
    },
});
const rooms = Bun.spawn(
    [process.execPath, "--watch", "src/server/server.ts", "--port", String(roomPort)],
    { cwd: root, stdin: "ignore", stdout: "inherit", stderr: "inherit" },
);

let stopping: Promise<void> | undefined;
function stop() {
    if (!stopping) {
        rooms.kill();
        stopping = web.close();
    }
    return stopping;
}

process.once("SIGINT", () => void stop());
process.once("SIGTERM", () => void stop());

try {
    await web.listen();
    web.printUrls();
    await rooms.exited;
} finally {
    await stop();
}
