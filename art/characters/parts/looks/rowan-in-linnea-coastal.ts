// Written by scripts/build-avatar-looks.ts.
export const look = "rowan-in-linnea-coastal";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/rowan/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/rowan/eyes-and-expression.part", import.meta.url).href },
    { slug: "keeper-hair", piece: "body", own: true, url: new URL("../own/rowan/keeper-hair.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/linnea-coastal/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/linnea-coastal/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/linnea-coastal/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/linnea-coastal/dress-fastenings.garment", import.meta.url).href },
    { slug: "shoulder-knit", piece: "scarf", url: new URL("../garments/linnea-coastal/shoulder-knit.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/rowan/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-coastal/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-coastal/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-coastal/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/rowan/bare-legs-2.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./rowan-in-linnea-coastal.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/rowan-in-linnea-coastal-detail.webp", import.meta.url).href;
