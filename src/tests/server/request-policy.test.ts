import { expect, test } from "bun:test";
import { serveRooms } from "@dylanebert/shallot/multiplayer/bun";
import { farm } from "../../game/farm";
import { cohostPath } from "../../server/cohost-api";
import { cloudSavePath, requestPolicy } from "../../server/request-policy";

const peer = "127.0.0.1";
const origin = "https://farm.example";
const proxyUrl = "http://127.0.0.1:3010";

test("the game requires the correct upgrade path, reservation method, and public browser origin", () => {
    const guard = requestPolicy(origin);
    const decide = (path: string, method: string, headers: HeadersInit = {}) =>
        guard(new Request(proxyUrl + path, { method, headers }), peer)?.status;
    expect(decide("/healthz", "GET")).toBeUndefined();
    expect(decide("/rooms", "GET")).toBe(405);
    expect(decide("/rooms", "POST", { Origin: origin, Host: "farm.example" })).toBeUndefined();
    expect(decide("/rooms", "POST", { Origin: "https://other.example", Host: "farm.example" })).toBe(403);
    expect(decide("/rooms", "POST", { Origin: "http://farm.example", Host: "farm.example" })).toBe(403);
    expect(decide("/rooms", "POST", { Origin: "null" })).toBe(403);
    expect(decide(cloudSavePath, "GET", { "Sec-Fetch-Site": "same-site" })).toBe(403);
    expect(decide(cloudSavePath, "GET", { Host: "localhost:3010", Origin: "http://localhost:3010" })).toBeUndefined();
    // Co-host grant management follows the same origin rules as cloud saves.
    expect(decide(cohostPath, "POST", { "Sec-Fetch-Site": "cross-site" })).toBe(403);
    expect(decide(`${cohostPath}/${"a".repeat(64)}`, "DELETE", { "Sec-Fetch-Site": "same-site" })).toBe(403);
    expect(decide(cohostPath, "GET", { Host: "localhost:3010", Origin: "http://localhost:3010" })).toBeUndefined();
    expect(decide("/game?intent=join", "GET", { Upgrade: "websocket", Host: "farm.example", Origin: origin })).toBeUndefined();
    expect(decide("/healthz", "GET", { Upgrade: "websocket" })).toBe(404);
    expect(decide("/game", "GET", { Upgrade: "websocket" })).toBe(404);
    expect(() => requestPolicy(`${origin}/rooms`)).toThrow("HTTPS origin");
});

test("a peer cannot spend cloud requests to exhaust the admission budget or supply its own peer address", () => {
    let time = 0;
    const guard = requestPolicy(undefined, () => time);
    const cloud = new Request(proxyUrl + cloudSavePath);
    const reservation = (forwarded: string) => new Request(`${proxyUrl}/rooms`, {
        method: "POST", headers: { "X-Forwarded-For": forwarded },
    });
    function exhaust(request: (i: number) => Request) {
        for (let i = 0; i < 256; i++) {
            const result = guard(request(i), peer);
            if (result) return result;
        }
        throw new Error("Request budget did not stop accepting requests");
    }
    expect(exhaust(() => cloud).status).toBe(429);
    expect(guard(reservation("192.0.2.1"), peer)).toBeUndefined();
    const limited = exhaust((i) => reservation(`192.0.2.${i}`));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("1");
    expect(guard(reservation("192.0.2.1"), "127.0.0.2")).toBeUndefined();
    time += 1_000;
    expect(guard(reservation("192.0.2.1"), peer)).toBeUndefined();
    expect(guard(cloud, peer)).toBeUndefined();
});

test("the Shallot boundary rejects room reservations before taking the only room slot", async () => {
    const server = serveRooms(farm, { hostname: peer, port: 0, maxRooms: 1, guard: requestPolicy() });
    try {
        const base = `http://${peer}:${server.port}`;
        const refused = await fetch(`${base}/rooms`, { method: "POST", headers: { Origin: origin } });
        expect(refused.status).toBe(403);
        const allowed = await fetch(`${base}/rooms`, { method: "POST", headers: { Origin: base } });
        expect(allowed.status).toBe(201);
        const full = await fetch(`${base}/rooms`, { method: "POST", headers: { Origin: base } });
        expect(full.status).toBe(503);
        expect(await full.json()).toEqual({ error: "server-full" });
    } finally {
        server.stop();
    }
});

test("the total admission budget applies across peers and refills", () => {
    let time = 0;
    const guard = requestPolicy(undefined, () => time);
    const request = new Request(`${proxyUrl}/rooms`, { method: "POST" });
    let limitedAt: number | undefined;
    for (let peerIndex = 0; peerIndex < 256; peerIndex++) {
        if (guard(request, `192.0.2.${peerIndex}`)?.status === 429) {
            limitedAt = peerIndex;
            break;
        }
    }
    expect(limitedAt).toBeGreaterThan(1);
    expect(guard(request, "198.51.100.1")?.status).toBe(429);
    time += 1_000;
    expect(guard(request, "198.51.100.1")).toBeUndefined();
});
