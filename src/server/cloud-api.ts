import type { Database } from "bun:sqlite";
import { readCloudSave, validAccountKey } from "../domain/cloud-save";

export function hashAccountKey(key: string) {
    return new Bun.CryptoHasher("sha256").update(key).digest("hex");
}

export function cloudApi(db: Database) {
    db.run("CREATE TABLE IF NOT EXISTS cloud_profiles (owner TEXT PRIMARY KEY, data TEXT NOT NULL, revision INTEGER NOT NULL)");
    const get = db.query<{ data: string; revision: number }, [string]>("SELECT data, revision FROM cloud_profiles WHERE owner = ?");
    const hasWorld = db.query("SELECT 1 FROM homesteads WHERE owner = ? AND data IS NOT NULL");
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
            return response({ save: row ? JSON.parse(row.data) : null, revision: row?.revision ?? 0,
                homestead: Boolean(hasWorld.get(owner)) });
        }
        if (request.method !== "PUT") return response({ message: "Method unavailable." }, 405);
        const length = Number(request.headers.get("Content-Length"));
        const match = request.headers.get("If-Match");
        if (!match || !/^"\d{1,10}"$/.test(match)) return response({ message: "Save revision required." }, 428);
        if (!request.body || length > 24_000) return response({ message: "Save too large." }, 413);
        try {
            const reader = request.body.getReader();
            const chunks: Uint8Array[] = [];
            let bytes = 0;
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                bytes += value.length;
                if (bytes > 24_000) {
                    await reader.cancel();
                    return response({ message: "Save too large." }, 413);
                }
                chunks.push(value);
            }
            const save = readCloudSave(JSON.parse(Buffer.concat(chunks, bytes).toString()));
            if (!save) return response({ message: "Save data is invalid." }, 400);
            const revision = write(owner, Number(match.slice(1, -1)), JSON.stringify(save));
            return revision === undefined ? response({ message: "Another device has a newer save." }, 409) : response({ revision });
        } catch {
            return response({ message: "Could not read the save." }, 400);
        }
    };
}
