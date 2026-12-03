import type { Database } from "bun:sqlite";
import { readCloudSave, validAccountKey } from "../domain/cloud-save";
import { invalidCheckpointReason, readStoredCheckpoint } from "../game/checkpoint";
import { readBoundedBody } from "./request-body";

export const cloudSaveBodyLimit = 24_000;

export function hashAccountKey(key: string) {
    return new Bun.CryptoHasher("sha256").update(key).digest("hex");
}

export function cloudApi(db: Database) {
    db.run("CREATE TABLE IF NOT EXISTS cloud_profiles (owner TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL)");
    const get = db.query<{ data: string; revision: number }, [string]>("SELECT data, revision FROM cloud_profiles WHERE owner = ?");
    const world = db.query<{ data: string | null }, [string]>("SELECT data FROM homesteads WHERE owner = ?");
    const write = db.transaction((owner: string, expected: number, data: string) => {
        const revision = get.get(owner)?.revision ?? 0;
        if (revision !== expected) return;
        db.run(`INSERT INTO cloud_profiles (owner, data, revision) VALUES (?, ?, ?)
            ON CONFLICT(owner) DO UPDATE SET data = excluded.data, revision = excluded.revision`, [owner, data, revision + 1]);
        return revision + 1;
    });
    const response = (data: unknown, status = 200) => Response.json(data, {
        status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
    return async (request: Request) => {
        const auth = request.headers.get("Authorization");
        const key = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
        if (!validAccountKey(key)) return response({ message: "Enter a valid save key." }, 401);
        const owner = hashAccountKey(key);
        if (request.method === "GET") {
            const row = get.get(owner);
            const checkpoint = world.get(owner)?.data ?? null;
            const homestead = checkpoint !== null;
            const homesteadError = homestead && !readStoredCheckpoint(checkpoint) ? invalidCheckpointReason : undefined;
            return response({ save: row ? JSON.parse(row.data) : null, revision: row?.revision ?? 0,
                homestead, homesteadError });
        }
        if (request.method !== "PUT") return response({ message: "Method unavailable." }, 405);
        const length = Number(request.headers.get("Content-Length"));
        const match = request.headers.get("If-Match");
        if (!match || !/^"\d{1,10}"$/.test(match)) return response({ message: "Save revision required." }, 428);
        if (!request.body) return response({ message: "Save body required." }, 400);
        if (length > cloudSaveBodyLimit) return response({ message: "Save too large." }, 413);
        try {
            const body = await readBoundedBody(request.body, cloudSaveBodyLimit);
            if (body === undefined) return response({ message: "Save too large." }, 413);
            const save = readCloudSave(JSON.parse(body));
            if (!save) return response({ message: "Save data is invalid." }, 400);
            const revision = write(owner, Number(match.slice(1, -1)), JSON.stringify(save));
            return revision === undefined ? response({ message: "Another device has a newer save." }, 409) : response({ revision });
        } catch {
            return response({ message: "Could not read the save." }, 400);
        }
    };
}
