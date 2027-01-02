// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-linnea-midsummer";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/linnea-midsummer/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/linnea-midsummer/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/linnea-midsummer/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/linnea-midsummer/dress-fastenings.garment", import.meta.url).href },
    { slug: "bound-edges", piece: "scarf", url: new URL("../garments/linnea-midsummer/bound-edges.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-midsummer/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-midsummer/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-midsummer/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs.part", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-linnea-midsummer.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-linnea-midsummer-detail.webp", import.meta.url).href;
