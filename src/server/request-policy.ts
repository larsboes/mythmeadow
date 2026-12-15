import { cohostPath } from "./cohost-api";

export const cloudSavePath = "/api/cloud-save";

const maxPeers = 256;
const admission = { burst: 24, perSecond: 2, totalBurst: 64, totalPerSecond: 8 };
const cloud = { burst: 60, perSecond: 4, totalBurst: 180, totalPerSecond: 12 };

type Bucket = { at: number; left: number };

function spend(bucket: Bucket, at: number, burst: number, perSecond: number) {
    bucket.left = Math.min(burst, bucket.left + (at - bucket.at) * perSecond / 1000);
    bucket.at = at;
    if (bucket.left < 1) return false;
    bucket.left--;
    return true;
}

function budget(limit: typeof admission) {
    const peers = new Map<string, Bucket>();
    const total = { at: 0, left: limit.totalBurst };
    const refillMs = limit.burst / limit.perSecond * 1000;
    return (address: string, at: number) => {
        const peer = peers.get(address) ?? { at, left: limit.burst };
        if (!peers.delete(address) && peers.size >= maxPeers) {
            // Insertion order puts the least recently seen peer first. Evict only a fully refilled bucket.
            const oldest = peers.entries().next().value;
            if (!oldest || at - oldest[1].at < refillMs) return false;
            peers.delete(oldest[0]);
        }
        peers.set(address, peer);
        return spend(peer, at, limit.burst, limit.perSecond) && spend(total, at, limit.totalBurst, limit.totalPerSecond);
    };
}

function webOrigin(value: string) {
    const url = URL.parse(value);
    return url && (url.protocol === "http:" || url.protocol === "https:") && url.origin === value ? url : undefined;
}

const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

function allowedBrowser(request: Request, publicOrigin?: URL) {
    const site = request.headers.get("Sec-Fetch-Site");
    if (site === "cross-site" || site === "same-site") return false;
    const origin = request.headers.get("Origin");
    if (origin === null) return true; // CLI and health tooling do not attach browser origin headers.
    const url = webOrigin(origin);
    if (!url) return false;
    // HTTPS proxies terminate TLS and preserve the original Host. Ignore raw forwarded headers.
    const host = request.headers.get("Host")?.toLowerCase();
    return url.host === host && (!publicOrigin || url.origin === publicOrigin.origin || loopback.has(url.hostname));
}

/** Limit access before Shallot consumes reservations or upgrades a socket. */
export function requestPolicy(publicUrl?: string, now: () => number = performance.now.bind(performance)) {
    const publicOrigin = publicUrl ? webOrigin(publicUrl) : undefined;
    if (publicUrl && (!publicOrigin || publicOrigin.protocol !== "https:")) {
        throw new Error("FABLEFURROW_PUBLIC_ORIGIN must be an HTTPS origin without a path.");
    }
    const admit = budget(admission);
    const saves = budget(cloud);
    return (request: Request, peerAddress: string | undefined) => {
        const url = new URL(request.url);
        const upgrade = request.headers.has("Upgrade");
        const route = url.pathname;
        const account = route === cloudSavePath || route === cohostPath || route.startsWith(`${cohostPath}/`);
        if (!upgrade && route !== "/rooms" && !account) return;
        if (upgrade && (route !== "/game" || request.method !== "GET" || url.searchParams.get("intent") !== "join")) {
            return new Response("Game endpoint unavailable.", { status: 404 });
        }
        if (route === "/rooms" && request.method !== "POST") {
            return new Response("Use POST to reserve an invite.", { status: 405, headers: { Allow: "POST" } });
        }
        if (!allowedBrowser(request, publicOrigin)) return new Response("Origin refused.", { status: 403 });
        const take = account ? saves : admit;
        if (!take(peerAddress ?? "unknown", now())) {
            return Response.json({ message: "Too many requests. Try again shortly." }, {
                status: 429, headers: { "Retry-After": "1", "Cache-Control": "no-store" },
            });
        }
    };
}
