// Written by scripts/build-avatar-looks.ts.
export const look = "ren-in-kit-poppy";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/kit-poppy/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/kit-poppy/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/kit-poppy/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/kit-poppy/dress-fastenings.garment", import.meta.url).href },
    { slug: "bound-edges", piece: "scarf", url: new URL("../garments/kit-poppy/bound-edges.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/kit-poppy/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/kit-poppy/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/kit-poppy/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/ren/bare-legs-2.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-in-kit-poppy.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-in-kit-poppy-detail.webp", import.meta.url).href;
