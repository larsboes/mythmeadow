/** Number of set bits in a 32-bit mask (discovered landmarks, owned creatures, forage spots). */
export function countBits(mask: number): number {
    let count = 0;
    for (let bit = mask >>> 0; bit; bit &= bit - 1) count++;
    return count;
}
