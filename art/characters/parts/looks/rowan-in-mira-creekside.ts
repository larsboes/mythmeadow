// Written by scripts/build-avatar-looks.ts.
export const look = "rowan-in-mira-creekside";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/rowan/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/rowan/eyes-and-expression.part", import.meta.url).href },
    { slug: "keeper-hair", piece: "body", own: true, url: new URL("../own/rowan/keeper-hair.part", import.meta.url).href },
    { slug: "river-jersey", piece: "blouse", url: new URL("../garments/mira-creekside/river-jersey.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/mira-creekside/cap-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/rowan/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mira-creekside/pressed-twill.garment", import.meta.url).href },
    { slug: "brass-slider", piece: "clasp", url: new URL("../garments/mira-creekside/brass-slider.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/rowan/bare-legs.part", import.meta.url).href },
    { slug: "cream-leather-sneakers", piece: "boot", url: new URL("../garments/mira-creekside/cream-leather-sneakers.garment", import.meta.url).href },
    { slug: "crossbody-bag", piece: "bag", url: new URL("../garments/mira-creekside/crossbody-bag.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./rowan-in-mira-creekside.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/rowan-in-mira-creekside-detail.webp", import.meta.url).href;
