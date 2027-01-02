// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-jun-coast";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "travel-shirt", piece: "blouse", url: new URL("../garments/jun-coast/travel-shirt.garment", import.meta.url).href },
    { slug: "fastenings", piece: "clasp", url: new URL("../garments/jun-coast/fastenings.garment", import.meta.url).href },
    { slug: "waistband", piece: "body", url: new URL("../garments/jun-coast/waistband.garment", import.meta.url).href },
    { slug: "zip-facing", piece: "body", url: new URL("../garments/jun-coast/zip-facing.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/jun-coast/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/jun-coast/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/jun-coast/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/jun-coast/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-jun-coast.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-jun-coast-detail.webp", import.meta.url).href;
