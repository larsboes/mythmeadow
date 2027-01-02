// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-linnea-tweed";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-4.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/linnea-tweed/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-tweed/collar-fasteners.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/linnea-tweed/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/linnea-tweed/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/linnea-tweed/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-tweed/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-tweed/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-tweed/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-linnea-tweed.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-linnea-tweed-detail.webp", import.meta.url).href;
