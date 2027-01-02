// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-linnea-riviera";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/linnea-riviera/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/linnea-riviera/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/linnea-riviera/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/linnea-riviera/dress-fastenings.garment", import.meta.url).href },
    { slug: "bound-edges", piece: "scarf", url: new URL("../garments/linnea-riviera/bound-edges.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-riviera/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-riviera/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-riviera/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs-2.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-linnea-riviera.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-linnea-riviera-detail.webp", import.meta.url).href;
