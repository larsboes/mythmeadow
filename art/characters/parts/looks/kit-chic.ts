// Written by scripts/build-avatar-looks.ts.
export const look = "kit-chic";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets-3.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-chic/bronze-spectacles.garment", import.meta.url).href },
    { slug: "camel-trench-coat", piece: "trench", url: new URL("../garments/kit-chic/camel-trench-coat.garment", import.meta.url).href },
    { slug: "burgundy-scarf-and-turtleneck", piece: "scarf", url: new URL("../garments/kit-chic/burgundy-scarf-and-turtleneck.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-chic/compass-brooch.garment", import.meta.url).href },
    { slug: "trench-buttons-and-buckle", piece: "clasp", url: new URL("../garments/kit-chic/trench-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/kit-chic/trench-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-chic/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-chic/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-chic/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-chic.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-chic-detail.webp", import.meta.url).href;
