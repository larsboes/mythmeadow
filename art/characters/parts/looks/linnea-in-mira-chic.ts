// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-mira-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "travel-dress", piece: "bodice", url: new URL("../garments/mira-chic/travel-dress.garment", import.meta.url).href },
    { slug: "belt-loop", piece: "clasp", url: new URL("../garments/mira-chic/belt-loop.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/mira-chic/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/mira-chic/turned-edge.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "sand-walking-coat", piece: "trench", url: new URL("../garments/mira-chic/sand-walking-coat.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mira-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "tights", piece: "leg", url: new URL("../garments/mira-chic/tights.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-chic/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-chic/ankle-trim.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-mira-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-mira-chic-detail.webp", import.meta.url).href;
