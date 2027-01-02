// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-coastal";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/linnea-coastal/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/linnea-coastal/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/linnea-coastal/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/linnea-coastal/dress-fastenings.garment", import.meta.url).href },
    { slug: "shoulder-knit", piece: "scarf", url: new URL("../garments/linnea-coastal/shoulder-knit.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-coastal/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-coastal/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-coastal/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/linnea/bare-legs.part", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", url: new URL("../garments/linnea-coastal/sea-glass-barrette.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-coastal.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-coastal-detail.webp", import.meta.url).href;
