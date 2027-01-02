// Written by scripts/build-avatar-looks.ts.
export const look = "ren-in-linnea-tweed";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/linnea-tweed/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-tweed/collar-fasteners.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/linnea-tweed/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/linnea-tweed/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/linnea-tweed/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-tweed/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-tweed/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-tweed/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-in-linnea-tweed.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-in-linnea-tweed-detail.webp", import.meta.url).href;
