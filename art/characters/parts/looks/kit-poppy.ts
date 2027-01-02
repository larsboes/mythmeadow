// Written by scripts/build-avatar-looks.ts.
export const look = "kit-poppy";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-poppy/bronze-spectacles.garment", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/kit-poppy/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/kit-poppy/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/kit-poppy/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/kit-poppy/dress-fastenings.garment", import.meta.url).href },
    { slug: "bound-edges", piece: "scarf", url: new URL("../garments/kit-poppy/bound-edges.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/kit-poppy/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/kit-poppy/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/kit-poppy/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/kit/bare-legs-3.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-poppy.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-poppy-detail.webp", import.meta.url).href;
