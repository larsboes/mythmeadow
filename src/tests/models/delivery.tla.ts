import { Market } from "../../domain/valley-events";

// npx tla@0.0.22 src/tests/models/delivery.tla.ts -workers 1 -frame
// One selected player per connection. Index by identity, not by reusable slot.
type Player = 0 | 1 | 2;
let slots = [-1, -1, -1];
let market = 0;
let cropVolunteer = 0;
let promisedBy = -1;

// src/game/farm.ts:66-71. Joining after a leave can reuse any gap.
export const join = (player: Player) => {
    if (slots[player] !== -1) return;
    const free = [0, 1, 2].find(slot => !slots.includes(slot));
    if (free !== undefined) slots[player] = free;
};

// src/game/farm.ts:97-102. Shallot despawns the avatar after onLeave.
export const leave = (player: Player) => {
    const slot = slots[player];
    if (slot === -1) return;
    if (cropVolunteer === slot + 1) cropVolunteer = 0;
    slots[player] = -1;
    if (promisedBy === player) promisedBy = -1;
};

// Importing market-delivery.ts exceeds tla-ts's default heap. Project to calls at the court:
// src/domain/market-delivery.ts:7-17 and src/game/town-handlers.ts:46-49. Other positions stutter.
export const volunteerOrWithdraw = (player: Player, volunteer: boolean) => {
    const slot = slots[player];
    if (slot === -1) return;
    const current = cropVolunteer - 1;
    if (market & Market.Produce) cropVolunteer = 0;
    else if (volunteer) cropVolunteer = slot + 1;
    else if (current === slot) cropVolunteer = 0;

    // Independent history: who made the promise, without encoding their slot.
    if (volunteer && !(market & Market.Produce)) promisedBy = player;
    if (!volunteer && promisedBy === player) promisedBy = -1;
};

// src/game/town-handlers.ts:51-56. Only a full donation changes the board.
export const donate = (player: Player) => {
    if (slots[player] === -1 || (market & Market.Produce)) return;
    cropVolunteer = 0;
    market = market | Market.Produce;
    promisedBy = -1;
};

// src/game/snapshot.ts:38 and src/client/views/delivery-board.ts:28.
export const seatedOrNobody = () => cropVolunteer === 0 || slots.includes(cropVolunteer - 1);
export const noInheritedPromise = () => cropVolunteer === 0 ? promisedBy === -1 : slots.indexOf(cropVolunteer - 1) === promisedBy;
