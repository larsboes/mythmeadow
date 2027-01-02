// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-linnea-boulevard";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "camel-walking-coat", piece: "trench", url: new URL("../garments/linnea-boulevard/camel-walking-coat.garment", import.meta.url).href },
    { slug: "brass-fasteners", piece: "clasp", url: new URL("../garments/linnea-boulevard/brass-fasteners.garment", import.meta.url).href },
    { slug: "ivory-roll-neck", piece: "scarf", url: new URL("../garments/linnea-boulevard/ivory-roll-neck.garment", import.meta.url).href },
    { slug: "walking-coat-lining", piece: "trench", url: new URL("../garments/linnea-boulevard/walking-coat-lining.garment", import.meta.url).href },
    { slug: "structured-saddle-bag", piece: "case", url: new URL("../garments/linnea-boulevard/structured-saddle-bag.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/linnea-boulevard/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-boulevard/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-boulevard/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-boulevard/trench-sleeves.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-linnea-boulevard.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-linnea-boulevard-detail.webp", import.meta.url).href;
