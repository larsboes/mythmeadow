import { readStorage, writeStorage } from "./storage/local";

const storageKey = "mythmeadow:reduce-motion";
const system = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)");
let reduced = readStorage(storageKey) === "on";

/** A player can request less motion, never override a system request for it. */
export const motion = new class extends EventTarget {
    get matches() { return reduced || Boolean(system && system.matches); }
    get manual() { return reduced; }
    toggle() {
        reduced = !reduced;
        writeStorage(storageKey, reduced ? "on" : "off");
        this.dispatchEvent(new Event("change"));
    }
};
if (system) system.addEventListener("change", () => motion.dispatchEvent(new Event("change")));
