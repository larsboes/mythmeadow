// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-linnea-breeze";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-4.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/linnea-breeze/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-breeze/collar-fasteners.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-breeze/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-breeze/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-breeze/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-breeze/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-linnea-breeze.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-linnea-breeze-detail.webp", import.meta.url).href;
