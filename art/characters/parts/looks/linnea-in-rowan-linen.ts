// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-rowan-linen";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "travel-shirt", piece: "blouse", url: new URL("../garments/rowan-linen/travel-shirt.garment", import.meta.url).href },
    { slug: "fastenings", piece: "clasp", url: new URL("../garments/rowan-linen/fastenings.garment", import.meta.url).href },
    { slug: "waistband", piece: "body", url: new URL("../garments/rowan-linen/waistband.garment", import.meta.url).href },
    { slug: "shirt-sleeves", piece: "sleeves", url: new URL("../garments/rowan-linen/shirt-sleeves.garment", import.meta.url).href },
    { slug: "rolled-shirt-cuffs", piece: "sleeves", url: new URL("../garments/rowan-linen/rolled-shirt-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-linen/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/linnea/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/rowan-linen/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-rowan-linen.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-rowan-linen-detail.webp", import.meta.url).href;
