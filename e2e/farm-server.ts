import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../src/server/server.ts", import.meta.url));

function startProcess(cwd: string, port: string, maxRooms?: number) {
    const child = spawn("bun", [entry, "--port", port], {
        cwd,
        stdio: ["ignore", "pipe", "pipe"],
        // Never send dialogue to an external provider from tests, even if enabled locally.
        env: { ...process.env, FABLEFURROW_DB: join(cwd, "fablefurrow.sqlite"),
            FABLEFURROW_GEMINI_API_KEY: "", FABLEFURROW_GEMINI_MODEL: "",
            ...(maxRooms === undefined ? {} : { FABLEFURROW_MAX_ROOMS: String(maxRooms) }) },
    });
    const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
    const ready = new Promise<string>((resolve, reject) => {
        let stderr = "";
        const timer = setTimeout(() => reject(new Error(`Farm server did not start.\n${stderr}`)), 20_000);
        const fail = (error: Error) => { clearTimeout(timer); reject(error); };
        child.stderr.setEncoding("utf8").on("data", (chunk: string) => { stderr = (stderr + chunk).slice(-4096); });
        child.once("error", fail);
        child.once("close", (code) => fail(new Error(`Farm server exited during startup (${code}).\n${stderr}`)));
        createInterface({ input: child.stdout }).on("line", (line) => {
            const url = /^Fablefurrow is running at (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line)?.[1];
            if (!url) return;
            clearTimeout(timer);
            resolve(url);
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
export async function startFarmServer({ maxRooms }: { maxRooms?: number } = {}) {
    const cwd = await mkdtemp(join(tmpdir(), "fablefurrow-e2e-"));
    let server = startProcess(cwd, "0", maxRooms);
    const close = async () => {
        try {
            await server.stop();
        } finally {
            await rm(cwd, { recursive: true, force: true });
        }
    };
    try {
        const url = await server.ready;
        return {
            url,
            async restart() {
                await server.stop();
                // Keep the origin stable so Continue reads the same browser-local profile.
                server = startProcess(cwd, new URL(url).port, maxRooms);
                await server.ready;
            },
            close,
        };
    } catch (error) {
        await close();
        throw error;
    }
}
