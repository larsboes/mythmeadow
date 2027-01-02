// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-mira-festival";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "folded-linen", piece: "bolero", url: new URL("../garments/mira-festival/folded-linen.garment", import.meta.url).href },
    { slug: "festival-bolero", piece: "bolero", url: new URL("../garments/mira-festival/festival-bolero.garment", import.meta.url).href },
    { slug: "bolero-braid", piece: "sprigs", url: new URL("../garments/mira-festival/bolero-braid.garment", import.meta.url).href },
    { slug: "bolero-buttons", piece: "clasp", url: new URL("../garments/mira-festival/bolero-buttons.garment", import.meta.url).href },
    { slug: "bolero-3-4-sleeves", piece: "sleeves", url: new URL("../garments/mira-festival/bolero-3-4-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons-and-piping", piece: "studs", url: new URL("../garments/mira-festival/cuff-buttons-and-piping.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands-2.part", import.meta.url).href },
    { slug: "crimson-festival-sash", piece: "sash", url: new URL("../garments/mira-festival/crimson-festival-sash.garment", import.meta.url).href },
    { slug: "river-festival-wrap-skirt", piece: "skirt", url: new URL("../garments/mira-festival/river-festival-wrap-skirt.garment", import.meta.url).href },
    { slug: "bare-calves", piece: "leg", own: true, url: new URL("../own/linnea/bare-calves.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-festival/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-festival/ankle-trim.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-mira-festival.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-mira-festival-detail.webp", import.meta.url).href;
