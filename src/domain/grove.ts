/**
 * Felled trees. A tree stands in `region.trees` at a fixed index, so a felled one is just
 * (zone, index, when). A short ring of slots keeps the latest few; each tree regrows by itself
 * after `REGROW_SECONDS`, so a forest is never permanently bare and no save field is needed.
 */

/** One valley day is 240 seconds; a stump grows back over one day. */
export const REGROW_SECONDS = 240;

const OCCUPIED = 0x80000000;
const TIME_BITS = 17;
const TIME_MASK = (1 << TIME_BITS) - 1;
const INDEX_BITS = 7;
const MAX_TREE_INDEX = (1 << INDEX_BITS) - 1;
const MAX_GROVE_ZONE = 15;

export type FelledTree = { readonly zone: number; readonly index: number; readonly at: number };

/** Pack a felled tree into one u32: occupied flag, zone, tree index, and the second it fell (mod 2^17). */
export function encodeFelled(zone: number, index: number, seconds: number) {
    return (OCCUPIED | (zone & MAX_GROVE_ZONE) << 24 | (index & MAX_TREE_INDEX) << TIME_BITS | (seconds & TIME_MASK)) >>> 0;
}

export function decodeFelled(value: number): FelledTree | undefined {
    if (!(value & OCCUPIED)) return undefined;
    return { zone: (value >>> 24) & MAX_GROVE_ZONE, index: (value >>> TIME_BITS) & MAX_TREE_INDEX, at: value & TIME_MASK };
}

/** Whole seconds since the tree fell, correct across the 2^17-second wrap. */
function secondsSinceFelled(at: number, nowSeconds: number) {
    return (nowSeconds - at) & TIME_MASK;
}

export function activeFelled(slots: readonly number[], nowSeconds: number): FelledTree[] {
    return slots.flatMap((value) => {
        const tree = decodeFelled(value);
        return tree && secondsSinceFelled(tree.at, nowSeconds) < REGROW_SECONDS ? [tree] : [];
    });
}

/** Indexes of this district's trees that are down right now. */
export function felledIn(felled: readonly FelledTree[], zone: number): ReadonlySet<number> {
    return new Set(felled.filter((tree) => tree.zone === zone).map((tree) => tree.index));
}

/** The slot to write next: an empty or regrown one first, otherwise the tree that fell longest ago. */
export function nextGroveSlot(slots: readonly number[], nowSeconds: number) {
    let oldest = 0, oldestAge = -1;
    for (const [slot, value] of slots.entries()) {
        const tree = decodeFelled(value);
        if (!tree) return slot;
        const age = secondsSinceFelled(tree.at, nowSeconds);
        if (age >= REGROW_SECONDS) return slot;
        if (age > oldestAge) [oldest, oldestAge] = [slot, age];
    }
    return oldest;
}
