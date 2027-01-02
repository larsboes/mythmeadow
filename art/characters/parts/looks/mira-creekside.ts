// Written by scripts/build-avatar-looks.ts.
export const look = "mira-creekside";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "river-jersey", piece: "blouse", url: new URL("../garments/mira-creekside/river-jersey.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/mira-creekside/cap-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mira-creekside/pressed-twill.garment", import.meta.url).href },
    { slug: "brass-slider", piece: "clasp", url: new URL("../garments/mira-creekside/brass-slider.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs.part", import.meta.url).href },
    { slug: "cream-leather-sneakers", piece: "boot", url: new URL("../garments/mira-creekside/cream-leather-sneakers.garment", import.meta.url).href },
    { slug: "crossbody-bag", piece: "bag", url: new URL("../garments/mira-creekside/crossbody-bag.garment", import.meta.url).href },
    { slug: "straw-boater-and-folded-shades", piece: "hat", url: new URL("../garments/mira-creekside/straw-boater-and-folded-shades.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-creekside.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-creekside-detail.webp", import.meta.url).href;
