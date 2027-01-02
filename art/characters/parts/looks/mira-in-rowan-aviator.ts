// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-rowan-aviator";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "cable-knit-sweater", piece: "body", url: new URL("../garments/rowan-aviator/cable-knit-sweater.garment", import.meta.url).href },
    { slug: "chore-jacket", piece: "jacket", url: new URL("../garments/rowan-aviator/chore-jacket.garment", import.meta.url).href },
    { slug: "jacket-stitching-and-pin", piece: "sprigs", url: new URL("../garments/rowan-aviator/jacket-stitching-and-pin.garment", import.meta.url).href },
    { slug: "jacket-buttons-and-buckle", piece: "clasp", url: new URL("../garments/rowan-aviator/jacket-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "orchard-belt", piece: "body", url: new URL("../garments/rowan-aviator/orchard-belt.garment", import.meta.url).href },
    { slug: "shirt-sleeves", piece: "sleeves", url: new URL("../garments/rowan-aviator/shirt-sleeves.garment", import.meta.url).href },
    { slug: "rolled-shirt-cuffs", piece: "sleeves", url: new URL("../garments/rowan-aviator/rolled-shirt-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-aviator/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-aviator/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-aviator/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-rowan-aviator.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-rowan-aviator-detail.webp", import.meta.url).href;
