// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-mira-festival";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "folded-linen", piece: "bolero", url: new URL("../garments/mira-festival/folded-linen.garment", import.meta.url).href },
    { slug: "festival-bolero", piece: "bolero", url: new URL("../garments/mira-festival/festival-bolero.garment", import.meta.url).href },
    { slug: "bolero-braid", piece: "sprigs", url: new URL("../garments/mira-festival/bolero-braid.garment", import.meta.url).href },
    { slug: "bolero-buttons", piece: "clasp", url: new URL("../garments/mira-festival/bolero-buttons.garment", import.meta.url).href },
    { slug: "bolero-3-4-sleeves", piece: "sleeves", url: new URL("../garments/mira-festival/bolero-3-4-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons-and-piping", piece: "studs", url: new URL("../garments/mira-festival/cuff-buttons-and-piping.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands.part", import.meta.url).href },
    { slug: "crimson-festival-sash", piece: "sash", url: new URL("../garments/mira-festival/crimson-festival-sash.garment", import.meta.url).href },
    { slug: "river-festival-wrap-skirt", piece: "skirt", url: new URL("../garments/mira-festival/river-festival-wrap-skirt.garment", import.meta.url).href },
    { slug: "bare-calves", piece: "leg", own: true, url: new URL("../own/mei/bare-calves.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-festival/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-festival/ankle-trim.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-mira-festival.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-mira-festival-detail.webp", import.meta.url).href;
