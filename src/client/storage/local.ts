/** Key prefix used before the game was renamed from Fablefurrow on 2026-12-15. */
const renamedPrefix = "fablefurrow:";
const currentPrefix = "mythmeadow:";

let keysMoved = false;

/**
 * Move saves written under the old name to the current prefix. A key that already exists
 * under the current prefix wins, and the old copy is removed either way.
 */
export function moveRenamedKeys(storage: Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">): void {
    const old: string[] = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith(renamedPrefix)) old.push(key);
    }
    for (const key of old) {
        const current = currentPrefix + key.slice(renamedPrefix.length);
        const value = storage.getItem(key);
        if (value !== null && storage.getItem(current) === null) storage.setItem(current, value);
        storage.removeItem(key);
    }
}

/** localStorage, with old-name keys moved on first use so every read sees them. */
function storage(): Storage {
    if (!keysMoved) {
        keysMoved = true;
        moveRenamedKeys(localStorage);
    }
    return localStorage;
}

/** Safely read a string from localStorage, returning null if unavailable. */
export function readStorage(key: string): string | null {
    try {
        return storage().getItem(key);
    } catch {
        return null;
    }
}

/** Safely write a string to localStorage; returns false if storage is blocked or full. */
export function writeStorage(key: string, value: string): boolean {
    try {
        storage().setItem(key, value);
        return true;
    } catch {
        return false;
    }
}
