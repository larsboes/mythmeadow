import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { cohostGrantLimit, revokedCohostReason } from "../../domain/cloud-save";
import { farm } from "../../game/farm";
import { withHomesteadPersistence } from "../../game/persistence";
import { hashAccountKey } from "../../server/cloud-api";
import { cohostGrants, cohostPath } from "../../server/cohost-api";
import { openStoredRoom, willow, worldSave } from "../game/checkpoint-fixture";

const url = `http://localhost${cohostPath}`;
const call = (handle: (request: Request) => Promise<Response>, key: string | undefined, init: RequestInit = {}, path = url) =>
    handle(new Request(path, { ...init, headers: key ? { Authorization: `Bearer ${key}` } : {} }));

test("only the owner's key issues, lists and revokes co-host grants", async () => {
    using db = new Database(":memory:");
    const grants = cohostGrants(db, () => 1000);
    const handle = grants.handle;
    const owner = `home:${crypto.randomUUID()}`;
    const stranger = `home:${crypto.randomUUID()}`;

    expect((await call(handle, undefined)).status).toBe(401);
    expect((await call(handle, owner, { method: "POST", body: JSON.stringify({ name: "  " }) })).status).toBe(400);
    expect((await call(handle, owner, { method: "POST", body: JSON.stringify({ name: "x".repeat(25) }) })).status).toBe(400);

    const created = await call(handle, owner, { method: "POST", body: JSON.stringify({ name: " Sam " }) });
    expect(created.status).toBe(201);
    const { id, name, token, created: at } = await created.json() as { id: string; name: string; token: string; created: number };
    expect({ name, at }).toEqual({ name: "Sam", at: 1000 });
    expect(id).toBe(hashAccountKey(token));
    expect(grants.resolve(token)).toBe(hashAccountKey(owner));

    // The list never repeats the token, and a co-host token cannot manage grants.
    expect(await (await call(handle, owner)).json()).toEqual({ grants: [{ id, name: "Sam", created: 1000 }] });
    expect((await call(handle, token)).status).toBe(401);
    expect(await (await call(handle, stranger)).json()).toEqual({ grants: [] });
    expect((await call(handle, stranger, { method: "DELETE" }, `${url}/${id}`)).status).toBe(404);

    for (let i = 1; i < cohostGrantLimit; i++) {
        expect((await call(handle, owner, { method: "POST", body: JSON.stringify({ name: `Friend ${i}` }) })).status).toBe(201);
    }
    expect((await call(handle, owner, { method: "POST", body: JSON.stringify({ name: "One more" }) })).status).toBe(409);

    expect((await call(handle, owner, { method: "DELETE" }, `${url}/${id}`)).status).toBe(204);
    expect(grants.resolve(token)).toBeUndefined();
    expect((await call(handle, owner, { method: "DELETE" }, `${url}/${id}`)).status).toBe(404);
});

test("a live grant opens the owner's record and a revoked grant is refused", async () => {
    using db = new Database(":memory:");
    const grants = cohostGrants(db);
    const owner = `home:${crypto.randomUUID()}`;
    const response = await call(grants.handle, owner, { method: "POST", body: JSON.stringify({ name: "Sam" }) });
    const { id, token } = await response.json() as { id: string; token: string };
    const game = withHomesteadPersistence(farm, () => ({ saved: null, write: () => true }), Date.now, grants.resolve);
    const auth = (credential: string) => game.onAuth!(credential, new AbortController().signal);

    // The owner and the co-host claim the same record.
    expect(await auth(token)).toEqual({ playerId: `owner:${hashAccountKey(owner)}` });
    expect(await auth(owner)).toEqual({ playerId: `owner:${hashAccountKey(owner)}` });
    await call(grants.handle, owner, { method: "DELETE" }, `${url}/${id}`);
    expect(await auth(token)).toEqual({ reason: revokedCohostReason });
    expect(await auth(`cohost:${crypto.randomUUID()}`)).toEqual({ reason: revokedCohostReason });
});

test("a room stops saving once a newer claim supersedes its record", async () => {
    const record = { saved: JSON.stringify({ ...worldSave, resume: willow }) };
    let current = true;
    const room = await openStoredRoom(record, true, () => current);
    try {
        room.tick();
        room.player().chooseAppearance(0);
        room.tick();
        room.player().move(0, 1);
        room.tick();
        const accepted = room.writes.length;
        expect(accepted).toBeGreaterThan(0);

        current = false; // Another host reopened the homestead.
        room.player().move(0, 1);
        room.tick();
        expect(room.writes.length).toBe(accepted + 1);
        const kept = record.saved;
        room.player().move(0, -1);
        room.tick();
        expect(room.writes.length).toBe(accepted + 1);
        expect(record.saved).toBe(kept);
        expect(room.player().snapshot()?.superseded).toBe(true);
    } finally { room.close(); }
});
