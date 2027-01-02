// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-tweed";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/linnea-tweed/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-tweed/collar-fasteners.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/linnea-tweed/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/linnea-tweed/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/linnea-tweed/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-tweed/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-tweed/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-tweed/trench-sleeves.garment", import.meta.url).href },
    { slug: "center-part", piece: "smooth", own: true, url: new URL("../own/linnea/center-part-2.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-7.part", import.meta.url).href },
    { slug: "velvet-bow", piece: "clip", url: new URL("../garments/linnea-tweed/velvet-bow.garment", import.meta.url).href },
    { slug: "auburn-curls", piece: "ringlets", own: true, url: new URL("../own/linnea/auburn-curls.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "waves", own: true, url: new URL("../own/linnea/loose-ringlets-3.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-tweed.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-tweed-detail.webp", import.meta.url).href;
