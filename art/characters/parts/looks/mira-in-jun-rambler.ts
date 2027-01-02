// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-jun-rambler";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-4.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "indigo-jersey", piece: "tunic", url: new URL("../garments/jun-rambler/indigo-jersey.garment", import.meta.url).href },
    { slug: "folded-hood", piece: "body", url: new URL("../garments/jun-rambler/folded-hood.garment", import.meta.url).href },
    { slug: "hood-lining-and-zip-tape", piece: "sprigs", url: new URL("../garments/jun-rambler/hood-lining-and-zip-tape.garment", import.meta.url).href },
    { slug: "half-zip-and-buckles", piece: "clasp", url: new URL("../garments/jun-rambler/half-zip-and-buckles.garment", import.meta.url).href },
    { slug: "trail-belt-and-pouch", piece: "pouch", url: new URL("../garments/jun-rambler/trail-belt-and-pouch.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/jun-rambler/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/jun-rambler/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/jun-rambler/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/jun-rambler/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/jun-rambler/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-jun-rambler.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-jun-rambler-detail.webp", import.meta.url).href;
