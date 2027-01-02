// Written by scripts/build-avatar-looks.ts.
export const look = "rowan-in-linnea-fjord";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/rowan/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/rowan/eyes-and-expression.part", import.meta.url).href },
    { slug: "keeper-hair", piece: "body", own: true, url: new URL("../own/rowan/keeper-hair.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/linnea-fjord/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-fjord/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/linnea-fjord/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-fjord/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-fjord/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/rowan/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-fjord/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./rowan-in-linnea-fjord.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/rowan-in-linnea-fjord-detail.webp", import.meta.url).href;
