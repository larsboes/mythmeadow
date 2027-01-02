// Written by scripts/build-avatar-looks.ts.
export const look = "rowan-in-mei-pearl";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/rowan/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/rowan/eyes-and-expression.part", import.meta.url).href },
    { slug: "keeper-hair", piece: "body", own: true, url: new URL("../own/rowan/keeper-hair.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/mei-pearl/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/mei-pearl/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-pearl/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-pearl/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-pearl/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/rowan/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-pearl/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./rowan-in-mei-pearl.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/rowan-in-mei-pearl-detail.webp", import.meta.url).href;
