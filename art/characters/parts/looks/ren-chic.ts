// Written by scripts/build-avatar-looks.ts.
export const look = "ren-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "camel-trench-coat", piece: "trench", url: new URL("../garments/ren-chic/camel-trench-coat.garment", import.meta.url).href },
    { slug: "burgundy-scarf-and-turtleneck", piece: "scarf", url: new URL("../garments/ren-chic/burgundy-scarf-and-turtleneck.garment", import.meta.url).href },
    { slug: "trench-buttons-and-buckle", piece: "clasp", url: new URL("../garments/ren-chic/trench-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/ren-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/ren-chic/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/ren-chic/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/ren-chic/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-chic-detail.webp", import.meta.url).href;
