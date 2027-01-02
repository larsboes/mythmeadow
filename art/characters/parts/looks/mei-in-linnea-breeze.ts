// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-linnea-breeze";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/linnea-breeze/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-breeze/collar-fasteners.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-breeze/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-breeze/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-breeze/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-breeze/trench-sleeves.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-linnea-breeze.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-linnea-breeze-detail.webp", import.meta.url).href;
