import { TICKS_PER_SECOND } from "../../domain/valley-events";

// npx tla@0.0.22 src/tests/models/showcase.tla.ts -workers 1 -frame
// Each player selects a distinct appearance. A seat can change hands, a character cannot.
type Player = 0 | 1 | 2;
let occupants = [-1, -1, -1];
let markers: { slot: number; appearance: number; until: number }[] = [];
let author = -1;
let now = 0;

// src/game/farm.ts:58-62. A new join reuses the lowest vacant slot.
export const join = (player: Player) => {
    if (occupants.includes(player)) return;
    const seat = occupants.indexOf(-1);
    if (seat !== -1) occupants[seat] = player;
};

// src/game/farm.ts:88-98 leaves Showcase alone. Shallot retires an empty room
// (src/extras/multiplayer/room-host.ts:238-242), so keep one seat until the end.
export const leave = (player: Player) => {
    const seat = occupants.indexOf(player);
    if (seat === -1 || occupants.filter(value => value !== -1).length === 1) return;
    occupants[seat] = -1;
};

// Importing map.ts exceeds tla-ts's default heap. Keep two valid, matching decor words.
// src/domain/map.ts:195,207-209 and src/game/farm-handlers.ts:47-51. Adding the same
// component replaces it on the single plot (src/game/schema.ts:75, src/game/farm.ts:33-35).
const lifetime = TICKS_PER_SECOND * 60 * 10;
export const markOrReplace = (player: Player, decor: 0 | 1) => {
    const seat = occupants.indexOf(player);
    if (seat === -1) return;
    markers = [{ slot: decor, appearance: occupants[seat], until: now + lifetime }];
    author = player;
};

// Collapse idle connected ticks. Retain the exact boundary for marks made at ticks 0 and 1.
export const approachDeadline = () => {
    if (!markers.length || now > 1) return;
    now = lifetime - 1;
};

// Shallot src/extras/multiplayer/room-host.ts:231-236,783-788 and game.ts:358-362:
// a one-tick transport cut holds seats for resume, but skips their onSend callbacks.
export const tick = (allHeld: boolean) => {
    if (!occupants.some(value => value !== -1) || now === 1 || now >= lifetime + 1) return;
    now += 1;
    // src/game/farm.ts:45-52. One live sender suffices to remove the shared component.
    if (!allHeld && markers.length && now >= markers[0].until) markers = [];
};

export const atMostOne = () => markers.length <= 1;
export const namesSetter = () => markers.every(mark => mark.appearance === author);
export const goneAtDeadline = () => markers.every(mark => now < mark.until);
