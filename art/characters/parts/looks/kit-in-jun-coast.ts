// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-jun-coast";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "travel-shirt", piece: "blouse", url: new URL("../garments/jun-coast/travel-shirt.garment", import.meta.url).href },
    { slug: "fastenings", piece: "clasp", url: new URL("../garments/jun-coast/fastenings.garment", import.meta.url).href },
    { slug: "waistband", piece: "body", url: new URL("../garments/jun-coast/waistband.garment", import.meta.url).href },
    { slug: "zip-facing", piece: "body", url: new URL("../garments/jun-coast/zip-facing.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/jun-coast/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/jun-coast/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/jun-coast/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/kit/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/jun-coast/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-jun-coast.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-jun-coast-detail.webp", import.meta.url).href;
