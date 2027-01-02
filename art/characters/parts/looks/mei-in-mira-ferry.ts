// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-mira-ferry";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "travel-dress", piece: "bodice", url: new URL("../garments/mira-ferry/travel-dress.garment", import.meta.url).href },
    { slug: "belt-loop", piece: "clasp", url: new URL("../garments/mira-ferry/belt-loop.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/mira-ferry/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/mira-ferry/turned-edge.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs.part", import.meta.url).href },
    { slug: "cream-leather-sneakers", piece: "boot", url: new URL("../garments/mira-ferry/cream-leather-sneakers.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-mira-ferry.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-mira-ferry-detail.webp", import.meta.url).href;
