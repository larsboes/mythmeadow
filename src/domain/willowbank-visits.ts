import { dishCount, DISHES } from "./dishes";
import { styleShops, VALLEY_NPCS } from "./map";
import { Form } from "./story";
import { Market } from "./valley-events";

const favoriteDish = (id: number, dish: number, line: string) => ({ id, dish, label: `Share a ${DISHES[dish]!.name}`, line });

/** Persisted scene IDs. Keep them stable when adding more memories. */
export const willowVisits = [
    {
        name: styleShops[0].keeper, npc: VALLEY_NPCS[1].id, bond: "ellis", building: "atelier",
        workshop: "I've set the cutting table by the new atelier window. You can tell river blue from slate blue there, even on a grey day.",
        home: "This morning I found three different shades of river blue on the old shop curtains. I think I'll keep all three.",
        market: "The bolts keep slipping off the stall. I don't mind. It's good to have this many people pulling at the cloth again.",
        favorite: favoriteDish(0, 0, "Moonberry, with the ends almost burnt? That's how my grandmother made it. Hold that corner of the paper down. There should be enough for both of us."),
        dusk: { id: 1, label: "Stay while Ellis closes up", title: "River-blue Swatch", line: "I kept this piece from the first bolt we dyed after the flood. It isn't square, but I think you see why I couldn't cut it up. Here. It's yours now." },
        night: { id: 2, label: "Take the long way home with Ellis", title: "Lantern-stitch Ribbon", line: "See that last window down the road? I used to shut it early. Since you started coming by, I leave a light there so I know which way to look. I stitched the little window into this ribbon." },
    },
    {
        name: styleShops[1].keeper, npc: VALLEY_NPCS[2].id, bond: "vera", building: "bistro",
        workshop: "The tea house has a corner table no one can see from the street. That's where I take my tea when I want to hear myself think.",
        home: "The combs are clean. The shelves are dusted. I've spent the last ten minutes deciding whether to let the ivy keep the window.",
        market: "Listen to that. You can tell which stall is serving tea without looking. Nobody laughs that loudly when they're deciding on a hem.",
        favorite: favoriteDish(3, 0, "You've brought my favorite. The tart matches my apron, see? Anyone who asks about the stain gets told it's a new dye."),
        dusk: { id: 4, label: "Sit with Vera after the rush", title: "Copper Comb Charm", line: "There was a little comb hanging above the door before the flood. The water took the sign but left this. I could put it back up, but I'd rather you take it home." },
        night: { id: 5, label: "Watch the last light with Vera", title: "Starlight Hairpin", line: "I've spent all evening fitting this pin to people in my head. It only ever looked right on you. Sit still a moment, and I'll show you how it catches the light." },
    },
] as const;

export const willowMomentCount = 6;
export const willowVisitBits = (1 << willowMomentCount) - 1;

/** Look up the authored entries that can appear in a resident's memory list. */
export const eventsFor = (shop: number) => {
    const resident = willowVisits[shop];
    return resident ? [resident.favorite, resident.dusk, resident.night] as const : [];
};

export type VisitFacts = {
    market: number;
    phase: number;
    dishBag: number;
    bonds: { ellis: number; vera: number; partner: number; notes: number };
};

/** Get unrecorded encounters this visitor is eligible to confirm at the nearby shop. */
export function bondOptions(shop: number, facts: VisitFacts) {
    const resident = willowVisits[shop];
    if (!resident) return [];
    const { favorite, dusk, night } = resident;
    const { bonds, dishBag, phase, market } = facts;
    const score = bonds[resident.bond];
    const afterDusk = market === Market.Open && phase >= 2;
    return [
        ...(dishCount(dishBag, favorite.dish) > 0 ? [favorite] : []),
        ...(afterDusk && score >= 60 ? [dusk] : []),
        ...(afterDusk && phase === 3 && score >= 90 && bonds.partner === resident.npc + 1 ? [night] : []),
    ].filter(({ id }) => !(bonds.notes & (1 << id)));
}

/** Local, authored dialogue: town, story, and bond facts affect tone without an AI request. */
export function willowbankGreeting(shop: number, facts: VisitFacts & { form: number; town: { bistro: number; atelier: number } }) {
    const resident = willowVisits[shop];
    if (!resident) return "";
    if (facts.market === Market.Open && facts.phase >= 2) return resident.market;
    if (facts.bonds[resident.bond] >= 60) {
        if (facts.form === Form.Reedwake) return shop === 0
            ? "I found a dry way across the reeds you woke. Tell me you won't make me hem a coat underwater to thank you."
            : "I took the reed path back last night. It was so quiet I heard the new shoots brushing my boots.";
        if (facts.form === Form.Rainmantle) return shop === 0
            ? "That soil you watered grew the stems for a good green dye. I saved a little for the cuffs on your next coat."
            : "The beds you watered sent up the brightest little leaves. I brought two stems home for the mirror.";
    }
    return facts.town[resident.building] ? resident.workshop : resident.home;
}