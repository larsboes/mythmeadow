import { cloudApi } from "./cloud-api";
import { Database } from "bun:sqlite";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { serveRooms } from "@dylanebert/shallot/multiplayer/bun";
import { build } from "vite";
import { farm, withIonaDialogue } from "../game/farm";
import { withHomesteadPersistence } from "../game/persistence";
import { geminiIonaWriter } from "./gemini";

// A deployed server sets an absolute path; the default keeps local runs in the working directory.
const db = new Database(process.env.FABLEFURROW_DB ?? "fablefurrow.sqlite");
// WAL keeps saves durable across a restart without blocking reads. Back up with `sqlite3 .backup`, not cp.
db.run("PRAGMA journal_mode = WAL");
db.run("CREATE TABLE IF NOT EXISTS homesteads (owner TEXT PRIMARY KEY, data TEXT, revision INTEGER NOT NULL)");
const handleCloud = cloudApi(db);
const claimHomestead = db.transaction((owner: string) => {
    const row = db.query(`INSERT INTO homesteads (owner, revision) VALUES (?, 1)
        ON CONFLICT(owner) DO UPDATE SET revision = revision + 1
        RETURNING data, revision`).get(owner) as { data: string | null; revision: number };
    return {
        saved: row.data ? JSON.parse(row.data) : undefined,
        write: (data: string) => {
            db.run("UPDATE homesteads SET data = ? WHERE owner = ? AND revision = ?", [data, owner, row.revision]);
        },
    };
});

const { values } = parseArgs({
    options: {
        host: { type: "string", default: "127.0.0.1" },
        port: { type: "string", default: "3010" },
    },
});
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port");

const bundle = await build({
    root: resolve(import.meta.dirname, "../.."),
    configFile: false,
    worker: { format: "es" },
    build: { write: false, target: "es2022" },
    logLevel: "error",
});
if (!("output" in bundle)) throw new Error("Expected one browser build.");
const files = new Map(
    bundle.output.map((file) => [`/${file.fileName}`, file]),
);
const gzipAssets = new Map<string, Uint8Array<ArrayBuffer>>();
const key = process.env.FABLEFURROW_GEMINI_API_KEY;
const model = process.env.FABLEFURROW_GEMINI_MODEL;
const storyGame = key && model ? withIonaDialogue(geminiIonaWriter(key, model)) : farm;
const game = withHomesteadPersistence(storyGame, claimHomestead);
const server = serveRooms(game, {
    hostname: values.host,
    port,
    fetch(request) {
        const url = new URL(request.url);
        const path = url.pathname;
        if (path === "/api/cloud-save") {
            // Shallot types the callback synchronously. Bun fetch accepts its returned Promise.
            return handleCloud(request) as unknown as Response;
        }
        if (request.method !== "GET") return;
        // For the reverse proxy and uptime checks; it does not touch rooms or the database.
        if (path === "/healthz") return new Response("ok", { headers: { "Cache-Control": "no-store" } });
        const file = files.get(path === "/" ? "/index.html" : path);
        if (!file) return new Response(null, { status: 404 });
        const contents = file.type === "asset" ? file.source : file.code;
        const html = path === "/" || path.endsWith(".html");
        const type = html ? "text/html; charset=utf-8"
            : path.endsWith(".css") ? "text/css; charset=utf-8"
            : path.endsWith(".wasm") ? "application/wasm"
            : path.endsWith(".webp") ? "image/webp" : "text/javascript; charset=utf-8";
        const headers = new Headers({
            "Content-Type": type,
            "Cache-Control": html ? "no-cache" : "public, max-age=31536000, immutable",
        });
        if (!type.startsWith("image/")) {
            headers.set("Vary", "Accept-Encoding");
            if (request.headers.get("Accept-Encoding")?.split(",").some((encoding) => {
                const [name, weight] = encoding.trim().split(";");
                return name === "gzip" && (weight === undefined || Number(weight.trim().slice(2)) > 0);
            })) {
                let compressed = gzipAssets.get(path);
                if (!compressed) {
                    compressed = Bun.gzipSync(typeof contents === "string" ? contents : new Uint8Array(contents));
                    gzipAssets.set(path, compressed);
                }
                headers.set("Content-Encoding", "gzip");
                return new Response(compressed, { headers });
            }
        }
        return new Response(typeof contents === "string" ? contents : new Uint8Array(contents), { headers });
    },
});
const host = values.host.includes(":") ? `[${values.host}]` : values.host;
console.log(`Fablefurrow is running at http://${host}:${server.port}/`);
