import { cloudApi, cloudSaveBodyLimit } from "./cloud-api";
import { cohostGrants, cohostPath } from "./cohost-api";
import { acceptedEncoding, createCompressionCache } from "./compression";
import { Database } from "bun:sqlite";
import { parseArgs } from "node:util";
import { serveRooms } from "@dylanebert/shallot/multiplayer/bun";
import { farm, withIonaDialogue } from "../game/farm";
import { withHomesteadPersistence } from "../game/persistence";
import { geminiIonaWriter } from "./gemini";
import { resolveLanAddress } from "./lan-address";
import { cloudSavePath, requestPolicy } from "./request-policy";

/** The already-built page, worker chunks, and assets mounted by the room server. */
export type BrowserFiles = ReadonlyMap<string, string | Uint8Array<ArrayBuffer>>;

/** Host the game and its immutable browser assets without a development server. */
export async function serveMythmeadow(files: Pick<BrowserFiles, "get">) {
    const loopbackHost = "127.0.0.1";
    const { values } = parseArgs({
        options: {
            host: { type: "string" },
            port: { type: "string", default: "3010" },
            lan: { type: "boolean" },
            "lan-address": { type: "string" },
        },
    });
    const port = Number(values.port);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port");
    if (values.lan && values.host !== undefined) throw new Error("Use --lan-address instead of --host in LAN mode.");
    if (!values.lan && values["lan-address"] !== undefined) throw new Error("--lan-address requires LAN mode.");
    const lanAddress = values.lan ? await resolveLanAddress(values["lan-address"]) : undefined;
    const hostname = lanAddress ? "0.0.0.0" : values.host ?? loopbackHost;
    const guard = requestPolicy(process.env.MYTHMEADOW_PUBLIC_ORIGIN);
    const page = files.get("/index.html");
    if (!page) throw new Error("Missing browser entry point");
    // Add the selected invite address to the same built page in either delivery mode.
    const htmlPage = lanAddress ? (typeof page === "string" ? page : new TextDecoder().decode(page)).replace(
        "</head>", `<meta name="mythmeadow-lan-address" content="${lanAddress}"></head>`,
    ) : page;

    // A deployed server sets an absolute path; the default keeps local runs in the working directory.
    process.umask(0o077);
    const db = new Database(process.env.MYTHMEADOW_DB ?? "mythmeadow.sqlite");
    // WAL keeps saves durable across a restart without blocking reads. Back up with `sqlite3 .backup`, not cp.
    db.run("PRAGMA journal_mode = WAL");
    db.run("CREATE TABLE IF NOT EXISTS homesteads (owner TEXT PRIMARY KEY, data TEXT, revision INTEGER NOT NULL)");
    const handleCloud = cloudApi(db);
    const cohosts = cohostGrants(db);
    const claimHomestead = db.transaction((owner: string) => {
        const row = db.query(`INSERT INTO homesteads (owner, revision) VALUES (?, 1)
            ON CONFLICT(owner) DO UPDATE SET revision = revision + 1
            RETURNING data, revision`).get(owner) as { data: string | null; revision: number };
        return {
            saved: row.data,
            write: (data: string) =>
                db.run("UPDATE homesteads SET data = ? WHERE owner = ? AND revision = ?", [data, owner, row.revision]).changes > 0,
        };
    });

    /** Open rooms plus unclaimed room codes. A friends server needs few; override with MYTHMEADOW_MAX_ROOMS. */
    const defaultMaxRooms = 16;
    const maxRooms = Number(process.env.MYTHMEADOW_MAX_ROOMS ?? defaultMaxRooms);

    const compressed = createCompressionCache();
    const key = process.env.MYTHMEADOW_GEMINI_API_KEY;
    const model = process.env.MYTHMEADOW_GEMINI_MODEL;
    const storyGame = key && model ? withIonaDialogue(geminiIonaWriter(key, model)) : farm;
    const game = withHomesteadPersistence(storyGame, claimHomestead, Date.now, cohosts.resolve);
    const server = serveRooms(game, {
        hostname,
        port,
        maxRooms,
        guard,
        maxRequestBodySize: cloudSaveBodyLimit,
        development: false,
        fetch(request) {
            const url = new URL(request.url);
            const path = url.pathname;
            if (path === cloudSavePath) {
                // Shallot types the callback synchronously. Bun fetch accepts its returned Promise.
                return handleCloud(request) as unknown as Response;
            }
            if (path === cohostPath || path.startsWith(`${cohostPath}/`)) return cohosts.handle(request) as unknown as Response;
            if (request.method !== "GET") return;
            // For the reverse proxy and uptime checks; it does not touch rooms or the database.
            if (path === "/healthz") return new Response("ok", { headers: { "Cache-Control": "no-store" } });
            const contents = path === "/" || path === "/index.html" ? htmlPage : files.get(path);
            if (contents === undefined) return new Response(null, { status: 404 });
            const html = path === "/" || path.endsWith(".html");
            const type = html ? "text/html; charset=utf-8"
                : path.endsWith(".css") ? "text/css; charset=utf-8"
                : path.endsWith(".wasm") ? "application/wasm"
                : /\.(mesh|garment|part|paint)$/.test(path) ? "application/octet-stream"
                : path.endsWith(".svg") ? "image/svg+xml"
                : path.endsWith(".webp") ? "image/webp" : "text/javascript; charset=utf-8";
            const headers = new Headers({
                "Content-Type": type,
                "Cache-Control": html ? "no-cache" : "public, max-age=31536000, immutable",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
            });
            if (!type.startsWith("image/")) {
                headers.set("Vary", "Accept-Encoding");
                const encoding = acceptedEncoding(request.headers.get("Accept-Encoding"));
                if (encoding) {
                    headers.set("Content-Encoding", encoding);
                    return new Response(compressed(path, encoding, contents), { headers });
                }
            }
            return new Response(contents, { headers });
        },
    });
    const localHost = lanAddress ? loopbackHost : hostname;
    const formattedHost = localHost.includes(":") ? `[${localHost}]` : localHost;
    console.log(`Mythmeadow is running at http://${formattedHost}:${server.port}/`);
    if (lanAddress) console.log(`LAN address: http://${lanAddress}:${server.port}/ (guests need HTTPS to run the 3D world)`);
}
