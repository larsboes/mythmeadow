// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-linnea-fjord";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/linnea-fjord/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-fjord/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/linnea-fjord/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-fjord/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-fjord/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-fjord/trench-sleeves.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-linnea-fjord.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-linnea-fjord-detail.webp", import.meta.url).href;
