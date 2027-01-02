// Written by scripts/build-avatar-looks.ts.
export const look = "mei-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-2.part", import.meta.url).href },
    { slug: "camel-trench-coat", piece: "trench", url: new URL("../garments/mei-chic/camel-trench-coat.garment", import.meta.url).href },
    { slug: "burgundy-scarf-and-turtleneck", piece: "scarf", url: new URL("../garments/mei-chic/burgundy-scarf-and-turtleneck.garment", import.meta.url).href },
    { slug: "trench-buttons-and-buckle", piece: "clasp", url: new URL("../garments/mei-chic/trench-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-chic/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-chic/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-chic/ankle-trim.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/mei-chic/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-chic-detail.webp", import.meta.url).href;
