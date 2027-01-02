// Written by scripts/build-avatar-looks.ts.
export const look = "jun-in-mei-pearl";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/jun/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/jun/eyes-and-expression.part", import.meta.url).href },
    { slug: "scout-hair", piece: "body", own: true, url: new URL("../own/jun/scout-hair.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/mei-pearl/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/mei-pearl/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-pearl/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-pearl/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-pearl/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/jun/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-pearl/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./jun-in-mei-pearl.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/jun-in-mei-pearl-detail.webp", import.meta.url).href;
