// Written by scripts/build-avatar-looks.ts.
export const look = "mira-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "loose-waves", piece: "body", own: true, url: new URL("../own/mira/loose-waves-2.part", import.meta.url).href },
    { slug: "travel-dress", piece: "bodice", url: new URL("../garments/mira-chic/travel-dress.garment", import.meta.url).href },
    { slug: "belt-loop", piece: "clasp", url: new URL("../garments/mira-chic/belt-loop.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/mira-chic/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/mira-chic/turned-edge.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "sand-walking-coat", piece: "trench", url: new URL("../garments/mira-chic/sand-walking-coat.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mira-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "tights", piece: "leg", url: new URL("../garments/mira-chic/tights.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-chic/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-chic/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-chic-detail.webp", import.meta.url).href;
