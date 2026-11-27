import { Zone, type Tile } from "./map";

export const Ferry = { Waiting: 0, Search: 1, FoundLens: 2, Ready: 3, Creek: 4, Ridge: 5 } as const;
export const FerryAction = { Speak: 0, Recover: 1, Test: 2, Creek: 3, Ridge: 4 } as const;
export const ferrySites = {
    nessa: { zone: Zone.LanternReach, tile: [9, 17] as Tile, name: "Nessa" },
    lens: { zone: Zone.LanternReach, tile: [14, 17] as Tile },
    alder: { zone: Zone.Mistwood, tile: [16, 16] as Tile, name: "Alder" },
} as const;

export const ferryCrossings = {
    creek: { from: [6, 20] as const, to: [3, 6] as const },
    ridge: { from: [0, 9] as const, to: [20, 13] as const },
};

export function ferryObjective(stage: number) {
    if (stage === Ferry.Search) return ferrySites.lens;
    if (stage === Ferry.FoundLens) return ferrySites.alder;
    return ferrySites.nessa;
}

type Site = { zone: number; tile: Tile };

export function ferryNearby(position: { zone: number; x: number; z: number }, site: Site) {
    return position.zone === site.zone && Math.abs(position.x - site.tile[0]) + Math.abs(position.z - site.tile[1]) <= 1;
}

export function ferryOptions(stage: number, position: { zone: number; x: number; z: number }) {
    if (stage === Ferry.Waiting && ferryNearby(position, ferrySites.nessa)) {
        return [{ action: FerryAction.Speak, label: "Ask Nessa about the ferry" }];
    }
    if (stage === Ferry.Search && ferryNearby(position, ferrySites.lens)) {
        return [{ action: FerryAction.Recover, label: "Lift the ferry lens from the reeds" }];
    }
    if (stage === Ferry.FoundLens && ferryNearby(position, ferrySites.alder)) {
        return [{ action: FerryAction.Test, label: "Test the signal with Alder" }];
    }
    if (stage === Ferry.Ready && ferryNearby(position, ferrySites.nessa)) {
        return [
            { action: FerryAction.Creek, label: "Light the creek landing" },
            { action: FerryAction.Ridge, label: "Light the ridge post" },
        ];
    }
    return [];
}

export function advanceFerry(stage: number, action: number) {
    if (stage === Ferry.Ready) return action === FerryAction.Creek ? Ferry.Creek : Ferry.Ridge;
    return stage + 1;
}

export function ferryDialogue(stage: number) {
    switch (stage) {
        case Ferry.Waiting: return { portrait: "nessa", speaker: "Nessa", line: "Before the flood, one lantern brought every boat home. Would you help me send that light again?", objective: "Meet Nessa beside the southern landing." };
        case Ferry.Search: return { portrait: "nessa", speaker: "Nessa", line: "The frame stayed, but the river carried its lens into the reeds. Look for a flash of brass where the dye path turns east.", objective: "Find the ferry lens east of the landing in Lantern Reach." };
        case Ferry.FoundLens: return { portrait: "alder", speaker: "Alder", line: "That's ferry glass, all right. Bring it to my workbench and we'll see what kind of beam it throws.", objective: "Take the lens to Alder on the Mistwood ridge." };
        case Ferry.Ready: return { portrait: "nessa", speaker: "Nessa", line: "One lens can guide the boats through the creek or show travelers the ridge descent. I trust you to choose where it will help most.", objective: "Return to Nessa and choose where to hang the light." };
        case Ferry.Creek: return { portrait: "nessa-lit", speaker: "Nessa", line: "See the light on the current? The landing is ready again. Come back after dusk and watch it reach the reeds.", objective: "The creek landing is lit." };
        default: return { portrait: "nessa-lit", speaker: "Nessa", line: "The ridge light is clear from the water. Nobody has to find the orchard trail in the dark now.", objective: "The ridge post is lit." };
    }
}
