// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-ren-sunday";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "travel-shirt", piece: "blouse", url: new URL("../garments/ren-sunday/travel-shirt.garment", import.meta.url).href },
    { slug: "fastenings", piece: "clasp", url: new URL("../garments/ren-sunday/fastenings.garment", import.meta.url).href },
    { slug: "waistband", piece: "body", url: new URL("../garments/ren-sunday/waistband.garment", import.meta.url).href },
    { slug: "cricket-knit-trim", piece: "body", url: new URL("../garments/ren-sunday/cricket-knit-trim.garment", import.meta.url).href },
    { slug: "shirt-sleeves", piece: "sleeves", url: new URL("../garments/ren-sunday/shirt-sleeves.garment", import.meta.url).href },
    { slug: "rolled-shirt-cuffs", piece: "sleeves", url: new URL("../garments/ren-sunday/rolled-shirt-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/ren-sunday/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/ren-sunday/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-ren-sunday.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-ren-sunday-detail.webp", import.meta.url).href;
