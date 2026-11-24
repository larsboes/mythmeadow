import { createServer } from "vite";

const roomPort = 3012;
const target = `http://127.0.0.1:${roomPort}`;
const web = await createServer({
    root: import.meta.dirname,
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: {
        host: "127.0.0.1",
        port: 5173,
        watch: { usePolling: true },
        proxy: {
            "/rooms": { target },
            "/game": { target, ws: true },
        },
    },
});
const rooms = Bun.spawn(
    [process.execPath, "--watch", "server.ts", "--port", String(roomPort)],
    { cwd: import.meta.dirname, stdin: "ignore", stdout: "inherit", stderr: "inherit" },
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
