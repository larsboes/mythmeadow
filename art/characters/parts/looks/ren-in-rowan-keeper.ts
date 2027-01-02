// Written by scripts/build-avatar-looks.ts.
export const look = "ren-in-rowan-keeper";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "work-shirt", piece: "body", url: new URL("../garments/rowan-keeper/work-shirt.garment", import.meta.url).href },
    { slug: "garden-overalls", piece: "overalls", url: new URL("../garments/rowan-keeper/garden-overalls.garment", import.meta.url).href },
    { slug: "botanical-embroidery", piece: "sprigs", url: new URL("../garments/rowan-keeper/botanical-embroidery.garment", import.meta.url).href },
    { slug: "overalls-hardware", piece: "clasp", url: new URL("../garments/rowan-keeper/overalls-hardware.garment", import.meta.url).href },
    { slug: "shirt-sleeves", piece: "sleeves", url: new URL("../garments/rowan-keeper/shirt-sleeves.garment", import.meta.url).href },
    { slug: "rolled-shirt-cuffs", piece: "sleeves", url: new URL("../garments/rowan-keeper/rolled-shirt-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands.part", import.meta.url).href },
    { slug: "tool-belt-and-holster", piece: "holster", url: new URL("../garments/rowan-keeper/tool-belt-and-holster.garment", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/rowan-keeper/cargo-trousers.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-keeper/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-keeper/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-in-rowan-keeper.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-in-rowan-keeper-detail.webp", import.meta.url).href;
