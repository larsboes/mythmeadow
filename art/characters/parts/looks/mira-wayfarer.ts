// Written by scripts/build-avatar-looks.ts.
export const look = "mira-wayfarer";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "festival-updo", piece: "body", own: true, url: new URL("../own/mira/festival-updo-2.part", import.meta.url).href },
    { slug: "low-french-twist", piece: "body", own: true, url: new URL("../own/mira/low-french-twist.part", import.meta.url).href },
    { slug: "pearl-comb", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/pearl-comb.part", import.meta.url).href },
    { slug: "day-bolero", piece: "blouse", url: new URL("../garments/mira-wayfarer/day-bolero.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/mira-wayfarer/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "petal-wrap", piece: "skirt", url: new URL("../garments/mira-wayfarer/petal-wrap.garment", import.meta.url).href },
    { slug: "twin-river-braid", piece: "stitches", url: new URL("../garments/mira-wayfarer/twin-river-braid.garment", import.meta.url).href },
    { slug: "day-braid-and-pearls", piece: "clasp", url: new URL("../garments/mira-wayfarer/day-braid-and-pearls.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mira-wayfarer/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "crossbody-bag", piece: "bag", url: new URL("../garments/mira-wayfarer/crossbody-bag.garment", import.meta.url).href },
    { slug: "straw-boater-and-folded-shades", piece: "hat", url: new URL("../garments/mira-wayfarer/straw-boater-and-folded-shades.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-wayfarer.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-wayfarer-detail.webp", import.meta.url).href;
