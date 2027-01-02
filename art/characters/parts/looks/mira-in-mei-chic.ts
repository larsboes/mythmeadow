// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-mei-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "camel-trench-coat", piece: "trench", url: new URL("../garments/mei-chic/camel-trench-coat.garment", import.meta.url).href },
    { slug: "burgundy-scarf-and-turtleneck", piece: "scarf", url: new URL("../garments/mei-chic/burgundy-scarf-and-turtleneck.garment", import.meta.url).href },
    { slug: "trench-buttons-and-buckle", piece: "clasp", url: new URL("../garments/mei-chic/trench-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-chic/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-chic/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-chic/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-mei-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-mei-chic-detail.webp", import.meta.url).href;
