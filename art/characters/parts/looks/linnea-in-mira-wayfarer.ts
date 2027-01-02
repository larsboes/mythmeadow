// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-mira-wayfarer";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "day-bolero", piece: "blouse", url: new URL("../garments/mira-wayfarer/day-bolero.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/mira-wayfarer/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "petal-wrap", piece: "skirt", url: new URL("../garments/mira-wayfarer/petal-wrap.garment", import.meta.url).href },
    { slug: "twin-river-braid", piece: "stitches", url: new URL("../garments/mira-wayfarer/twin-river-braid.garment", import.meta.url).href },
    { slug: "day-braid-and-pearls", piece: "clasp", url: new URL("../garments/mira-wayfarer/day-braid-and-pearls.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/linnea/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mira-wayfarer/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "crossbody-bag", piece: "bag", url: new URL("../garments/mira-wayfarer/crossbody-bag.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-mira-wayfarer.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-mira-wayfarer-detail.webp", import.meta.url).href;
