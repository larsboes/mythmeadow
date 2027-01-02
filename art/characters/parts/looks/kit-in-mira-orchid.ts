// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-mira-orchid";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets-8.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/mira-orchid/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/mira-orchid/collar-fasteners.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/mira-orchid/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/mira-orchid/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/kit/bare-legs-3.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mira-orchid/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mira-orchid/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-mira-orchid.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-mira-orchid-detail.webp", import.meta.url).href;
