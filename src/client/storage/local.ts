/** Safely read a string from localStorage, returning null if unavailable. */
export function readStorage(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** Safely write a string to localStorage; returns false if storage is blocked or full. */
export function writeStorage(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value);
        return true;
    } catch {
        return false;
    }
}
