import { Database } from "bun:sqlite";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { sharedBuildVariable } from "./global-setup";

const entry = fileURLToPath(new URL("../src/server/server.ts", import.meta.url));
const prebuiltEntry = fileURLToPath(new URL("./prebuilt-server.ts", import.meta.url));

type FarmServerOptions = { maxRooms?: number; lan?: { address?: string }; appRoot?: string };

function startProcess(cwd: string, port: string, databasePath: string, { maxRooms, lan, appRoot }: FarmServerOptions) {
    const lanArgs = lan ? ["--lan", ...(lan.address ? ["--lan-address", lan.address] : [])] : [];
    // Another app root builds its own files; this tree reuses the run's shared build when there is one.
    const serverEntry = appRoot ? resolve(appRoot, "src/server/server.ts")
        : process.env[sharedBuildVariable] ? prebuiltEntry : entry;
    const executable = !appRoot && process.env.MYTHMEADOW_TEST_EXECUTABLE;
    const child = spawn(executable ? resolve(executable) : "bun", [
        ...(executable ? [] : [serverEntry]), "--port", port, ...lanArgs,
    ], {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
        // Never send dialogue to an external provider from tests, even if enabled locally.
        env: { ...process.env, MYTHMEADOW_DB: databasePath,
            MYTHMEADOW_GEMINI_API_KEY: "", MYTHMEADOW_GEMINI_MODEL: "",
            ...(maxRooms === undefined ? {} : { MYTHMEADOW_MAX_ROOMS: String(maxRooms) }) },
    });
    const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
    const ready = new Promise<{ url: string; lanUrl?: string }>((resolve, reject) => {
        let url: string | undefined;
        let lanUrl: string | undefined;
        let stderr = "";
        const timer = setTimeout(() => reject(new Error(`Farm server did not start.\n${stderr}`)), 20_000);
        const fail = (error: Error) => { clearTimeout(timer); reject(error); };
        child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-4096); });
        child.once("error", fail);
        child.once("close", (code) => fail(new Error(`Farm server exited during startup (${code}).\n${stderr}`)));
        createInterface({ input: child.stdout }).on("line", (line) => {
            url ??= /^Mythmeadow is running at (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line)?.[1];
            lanUrl ??= /^Friends on your network can join at (http:\/\/[\d.]+:\d+\/)$/u.exec(line)?.[1];
            if (!url || (lan && !lanUrl)) return;
            clearTimeout(timer);
            resolve({ url, lanUrl });
        });
    });
    return {
        ready,
        async stop() {
            child.kill();
            await closed;
        },
    };
}

/** Run the real production server with an ephemeral port and a disposable SQLite database. */
export async function startFarmServer(options: FarmServerOptions = {}) {
    const cwd = await mkdtemp(join(tmpdir(), "mythmeadow-e2e-"));
    let databasePath = join(cwd, "mythmeadow.sqlite");
    let server = startProcess(cwd, "0", databasePath, options);
    const close = async () => {
        try {
            await server.stop();
        } finally {
            await rm(cwd, { recursive: true, force: true });
        }
    };
    try {
        const { url, lanUrl } = await server.ready;
        return {
            url,
            lanUrl,
            get databasePath() { return databasePath; },
            async restart(source: "current" | "snapshot" = "current") {
                if (source === "snapshot") {
                    // Snapshot the live WAL database. Start from the copy, never the original or its sidecars.
                    using db = new Database(databasePath, { readonly: true });
                    const snapshot = join(cwd, `${crypto.randomUUID()}.sqlite`);
                    db.run("VACUUM INTO ?", [snapshot]);
                    databasePath = snapshot;
                }
                await server.stop();
                // Keep the origin stable so Continue reads the same browser-local profile.
                server = startProcess(cwd, new URL(url).port, databasePath, options);
                await server.ready;
            },
            close,
        };
    } catch (error) {
        await close();
        throw error;
    }
}
