import { parseArgs } from "node:util";
import { serveRooms } from "@dylanebert/shallot/multiplayer/bun";
import { build } from "vite";
import { farm, withIonaDialogue } from "./farm";
import { geminiIonaWriter } from "./gemini";

const { values } = parseArgs({
    options: {
        host: { type: "string", default: "127.0.0.1" },
        port: { type: "string", default: "3010" },
    },
});
const port = Number(values.port);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("Invalid port");

const bundle = await build({
    root: import.meta.dirname,
    configFile: false,
    build: { write: false, target: "es2022" },
    logLevel: "error",
});
if (!("output" in bundle)) throw new Error("Expected one browser build.");
const files = new Map(
    bundle.output.map((file) => [`/${file.fileName}`, file]),
);
const key = process.env.FABLEFURROW_GEMINI_API_KEY;
const model = process.env.FABLEFURROW_GEMINI_MODEL;
const game = key && model ? withIonaDialogue(geminiIonaWriter(key, model)) : farm;
const server = serveRooms(game, {
    hostname: values.host,
    port,
    fetch(request) {
        if (request.method !== "GET") return;
        const path = new URL(request.url).pathname;
        const file = files.get(path === "/" ? "/index.html" : path);
        if (!file) return new Response(null, { status: 404 });
        const contents = file.type === "asset" ? file.source : file.code;
        const type = path === "/" || path === "/index.html" ? "text/html"
            : path.endsWith(".webp") ? "image/webp" : "text/javascript";
        return new Response(typeof contents === "string" ? contents : new Uint8Array(contents), {
            headers: { "Content-Type": type },
        });
    },
});
const host = values.host.includes(":") ? `[${values.host}]` : values.host;
console.log(`Fablefurrow is running at http://${host}:${server.port}/`);
