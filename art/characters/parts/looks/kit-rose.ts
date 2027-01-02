// Written by scripts/build-avatar-looks.ts.
export const look = "kit-rose";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-rose/bronze-spectacles.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-rose/compass-brooch.garment", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/kit-rose/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/kit-rose/collar-fasteners.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/kit-rose/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/kit-rose/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/kit-rose/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-rose/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-rose/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/kit-rose/trench-sleeves.garment", import.meta.url).href },
    { slug: "center-part", piece: "smooth", own: true, url: new URL("../own/kit/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/kit/brushed-lengths-3.part", import.meta.url).href },
    { slug: "velvet-bow", piece: "clip", url: new URL("../garments/kit-rose/velvet-bow.garment", import.meta.url).href },
    { slug: "auburn-curls", piece: "ringlets", own: true, url: new URL("../own/kit/auburn-curls-4.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "waves", own: true, url: new URL("../own/kit/loose-ringlets-6.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-rose.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-rose-detail.webp", import.meta.url).href;
