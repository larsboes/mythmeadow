// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-mira-study";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "field-shirt", piece: "blouse", url: new URL("../garments/mira-study/field-shirt.garment", import.meta.url).href },
    { slug: "shirt-facing-and-embroidery", piece: "body", url: new URL("../garments/mira-study/shirt-facing-and-embroidery.garment", import.meta.url).href },
    { slug: "sleeves", piece: "sleeves", url: new URL("../garments/mira-study/sleeves.garment", import.meta.url).href },
    { slug: "turned-cuffs", piece: "arm", url: new URL("../garments/mira-study/turned-cuffs.garment", import.meta.url).href },
    { slug: "cuff-tabs-and-buttons", piece: "arm", url: new URL("../garments/mira-study/cuff-tabs-and-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands-2.part", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/mira-study/cargo-trousers.garment", import.meta.url).href },
    { slug: "belt-and-loops", piece: "body", url: new URL("../garments/mira-study/belt-and-loops.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-study/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-study/ankle-trim.garment", import.meta.url).href },
    { slug: "crossbody-and-satchel", piece: "body", url: new URL("../garments/mira-study/crossbody-and-satchel.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-mira-study.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-mira-study-detail.webp", import.meta.url).href;
