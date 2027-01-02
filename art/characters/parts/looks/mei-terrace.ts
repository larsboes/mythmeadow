// Written by scripts/build-avatar-looks.ts.
export const look = "mei-terrace";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/mei-terrace/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/mei-terrace/inset-waist.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/mei-terrace/cap-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/mei-terrace/dress-fastenings.garment", import.meta.url).href },
    { slug: "bound-edges", piece: "scarf", url: new URL("../garments/mei-terrace/bound-edges.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mei-terrace/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-terrace/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs-2.part", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/mei-terrace/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-terrace.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-terrace-detail.webp", import.meta.url).href;
