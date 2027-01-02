// Written by scripts/build-avatar-looks.ts.
export const look = "rowan-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/rowan/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/rowan/eyes-and-expression.part", import.meta.url).href },
    { slug: "keeper-hair", piece: "body", own: true, url: new URL("../own/rowan/keeper-hair.part", import.meta.url).href },
    { slug: "camel-trench-coat", piece: "trench", url: new URL("../garments/rowan-chic/camel-trench-coat.garment", import.meta.url).href },
    { slug: "burgundy-scarf-and-turtleneck", piece: "scarf", url: new URL("../garments/rowan-chic/burgundy-scarf-and-turtleneck.garment", import.meta.url).href },
    { slug: "trench-buttons-and-buckle", piece: "clasp", url: new URL("../garments/rowan-chic/trench-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/rowan-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/rowan/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-chic/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-chic/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-chic/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./rowan-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/rowan-chic-detail.webp", import.meta.url).href;
