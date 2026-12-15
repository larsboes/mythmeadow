import type { Database } from "bun:sqlite";
import { cohostGrantLimit, cohostNameLimit, validAccountKey, validCohostGrant } from "../domain/cloud-save";
import { hashAccountKey } from "./cloud-api";
import { readBoundedBody } from "./request-body";

export const cohostPath = "/api/cohosts";
const bodyLimit = 256;

type GrantRow = { grant_hash: string; name: string; created: number };

/**
 * Owner-issued co-host grants. The table keeps only each token's hash; the token is returned once, at creation.
 * `resolve` maps a live token to the hashed owner id that room persistence claims.
 */
export function cohostGrants(db: Database, now: () => number = Date.now) {
    db.run(`CREATE TABLE IF NOT EXISTS cohost_grants (grant_hash TEXT PRIMARY KEY, owner TEXT NOT NULL,
        name TEXT NOT NULL, created INTEGER NOT NULL)`);
    const list = db.query<GrantRow, [string]>(
        "SELECT grant_hash, name, created FROM cohost_grants WHERE owner = ? ORDER BY created, grant_hash");
    const ownerOf = db.query<{ owner: string }, [string]>("SELECT owner FROM cohost_grants WHERE grant_hash = ?");
    const count = db.query<{ n: number }, [string]>("SELECT COUNT(*) AS n FROM cohost_grants WHERE owner = ?");
    const insert = db.transaction((owner: string, hash: string, name: string, created: number) => {
        if (count.get(owner)!.n >= cohostGrantLimit) return false;
        db.run("INSERT INTO cohost_grants (grant_hash, owner, name, created) VALUES (?, ?, ?, ?)", [hash, owner, name, created]);
        return true;
    });
    const response = (data: unknown, status = 200) => Response.json(data, {
        status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
    const grant = ({ grant_hash, name, created }: GrantRow) => ({ id: grant_hash, name, created });

    async function create(owner: string, request: Request) {
        if (!request.body) return response({ message: "Name the co-host." }, 400);
        let name: unknown;
        try {
            const body = await readBoundedBody(request.body, bodyLimit);
            if (body === undefined) return response({ message: "Request too large." }, 413);
            name = (JSON.parse(body) as { name?: unknown } | null)?.name;
        } catch {
            return response({ message: "Could not read the request." }, 400);
        }
        const trimmed = typeof name === "string" ? name.trim() : "";
        if (!trimmed || trimmed.length > cohostNameLimit) {
            return response({ message: `Use a name of 1 to ${cohostNameLimit} characters.` }, 400);
        }
        const token = `cohost:${crypto.randomUUID()}`;
        const row = { grant_hash: hashAccountKey(token), name: trimmed, created: now() };
        if (!insert(owner, row.grant_hash, row.name, row.created)) {
            return response({ message: `Revoke a co-host before adding another. The limit is ${cohostGrantLimit}.` }, 409);
        }
        return response({ ...grant(row), token }, 201);
    }

    return {
        resolve(token: string): string | undefined {
            return validCohostGrant(token) ? ownerOf.get(hashAccountKey(token))?.owner : undefined;
        },
        async handle(request: Request): Promise<Response> {
            const auth = request.headers.get("Authorization");
            const key = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
            // Only the owner's own key manages grants. A co-host token cannot issue or revoke grants.
            if (!validAccountKey(key)) return response({ message: "Enter a valid save key." }, 401);
            const owner = hashAccountKey(key);
            const path = new URL(request.url).pathname;
            if (path === cohostPath) {
                if (request.method === "GET") return response({ grants: list.all(owner).map(grant) });
                if (request.method === "POST") return create(owner, request);
                return response({ message: "Method unavailable." }, 405);
            }
            const id = path.slice(cohostPath.length + 1);
            if (request.method !== "DELETE" || !/^[\da-f]{64}$/.test(id)) return response({ message: "Not found." }, 404);
            const { changes } = db.run("DELETE FROM cohost_grants WHERE grant_hash = ? AND owner = ?", [id, owner]);
            return changes ? new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
                : response({ message: "Not found." }, 404);
        },
    };
}
