// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-ren-promenade";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "cable-knit-sweater", piece: "body", url: new URL("../garments/ren-promenade/cable-knit-sweater.garment", import.meta.url).href },
    { slug: "sage-blouson", piece: "jacket", url: new URL("../garments/ren-promenade/sage-blouson.garment", import.meta.url).href },
    { slug: "zip-piping", piece: "sprigs", url: new URL("../garments/ren-promenade/zip-piping.garment", import.meta.url).href },
    { slug: "zip-pull", piece: "clasp", url: new URL("../garments/ren-promenade/zip-pull.garment", import.meta.url).href },
    { slug: "orchard-belt", piece: "body", url: new URL("../garments/ren-promenade/orchard-belt.garment", import.meta.url).href },
    { slug: "jacket-sleeves", piece: "sleeves", url: new URL("../garments/ren-promenade/jacket-sleeves.garment", import.meta.url).href },
    { slug: "rolled-cuffs", piece: "sleeves", url: new URL("../garments/ren-promenade/rolled-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/ren-promenade/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/ren-promenade/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-ren-promenade.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-ren-promenade-detail.webp", import.meta.url).href;
