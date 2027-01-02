// Written by scripts/build-avatar-looks.ts.
export const look = "jun-scout";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/jun/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/jun/eyes-and-expression.part", import.meta.url).href },
    { slug: "scout-hair", piece: "body", own: true, url: new URL("../own/jun/scout-hair.part", import.meta.url).href },
    { slug: "scout-bandana", piece: "body", url: new URL("../garments/jun-scout/scout-bandana.garment", import.meta.url).href },
    { slug: "scout-tunic", piece: "tunic", url: new URL("../garments/jun-scout/scout-tunic.garment", import.meta.url).href },
    { slug: "undershirt-collar", piece: "body", url: new URL("../garments/jun-scout/undershirt-collar.garment", import.meta.url).href },
    { slug: "tunic-piping-and-emblem", piece: "sprigs", url: new URL("../garments/jun-scout/tunic-piping-and-emblem.garment", import.meta.url).href },
    { slug: "tunic-buttons-and-compass", piece: "clasp", url: new URL("../garments/jun-scout/tunic-buttons-and-compass.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/jun-scout/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/jun-scout/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/jun/arms-and-hands.part", import.meta.url).href },
    { slug: "trail-belt-and-pouch", piece: "pouch", url: new URL("../garments/jun-scout/trail-belt-and-pouch.garment", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/jun-scout/cargo-trousers.garment", import.meta.url).href },
    { slug: "pocket-rivets", piece: "leg", url: new URL("../garments/jun-scout/pocket-rivets.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/jun-scout/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/jun-scout/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./jun-scout.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/jun-scout-detail.webp", import.meta.url).href;
