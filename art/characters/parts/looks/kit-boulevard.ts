// Written by scripts/build-avatar-looks.ts.
export const look = "kit-boulevard";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-boulevard/bronze-spectacles.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-boulevard/compass-brooch.garment", import.meta.url).href },
    { slug: "camel-walking-coat", piece: "trench", url: new URL("../garments/kit-boulevard/camel-walking-coat.garment", import.meta.url).href },
    { slug: "brass-fasteners", piece: "clasp", url: new URL("../garments/kit-boulevard/brass-fasteners.garment", import.meta.url).href },
    { slug: "ivory-roll-neck", piece: "scarf", url: new URL("../garments/kit-boulevard/ivory-roll-neck.garment", import.meta.url).href },
    { slug: "walking-coat-lining", piece: "trench", url: new URL("../garments/kit-boulevard/walking-coat-lining.garment", import.meta.url).href },
    { slug: "structured-saddle-bag", piece: "case", url: new URL("../garments/kit-boulevard/structured-saddle-bag.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-boulevard/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-boulevard/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-boulevard/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/kit-boulevard/trench-sleeves.garment", import.meta.url).href },
    { slug: "center-part", piece: "smooth", own: true, url: new URL("../own/kit/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/kit/brushed-lengths-2.part", import.meta.url).href },
    { slug: "tortoiseshell-barrette", piece: "clip", url: new URL("../garments/kit-boulevard/tortoiseshell-barrette.garment", import.meta.url).href },
    { slug: "auburn-curls", piece: "ringlets", own: true, url: new URL("../own/kit/auburn-curls-4.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "waves", own: true, url: new URL("../own/kit/loose-ringlets-5.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-boulevard.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-boulevard-detail.webp", import.meta.url).href;
