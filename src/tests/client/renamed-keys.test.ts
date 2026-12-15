import { describe, expect, test } from "bun:test";
import { moveRenamedKeys } from "../../client/storage/local";

function memoryStorage(entries: Record<string, string>) {
    const map = new Map(Object.entries(entries));
    return {
        get length() { return map.size; },
        key: (i: number) => [...map.keys()][i] ?? null,
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => void map.set(k, v),
        removeItem: (k: string) => void map.delete(k),
        map,
    };
}

describe("moveRenamedKeys", () => {
    test("moves saves from the old name and keeps other keys", () => {
        const storage = memoryStorage({ "fablefurrow:profile": "{\"a\":1}", "fablefurrow:wardrobe": "w", other: "x" });
        moveRenamedKeys(storage);
        expect(Object.fromEntries(storage.map)).toEqual({ "mythmeadow:profile": "{\"a\":1}", "mythmeadow:wardrobe": "w", other: "x" });
    });

    test("a save under the current name wins over the old copy", () => {
        const storage = memoryStorage({ "fablefurrow:profile": "old", "mythmeadow:profile": "new" });
        moveRenamedKeys(storage);
        expect(Object.fromEntries(storage.map)).toEqual({ "mythmeadow:profile": "new" });
    });
});
