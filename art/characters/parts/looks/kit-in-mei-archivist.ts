// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-mei-archivist";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "archivist-waistcoat", piece: "bodice", url: new URL("../garments/mei-archivist/archivist-waistcoat.garment", import.meta.url).href },
    { slug: "mandarin-blouse", piece: "body", url: new URL("../garments/mei-archivist/mandarin-blouse.garment", import.meta.url).href },
    { slug: "waistcoat-buttons", piece: "clasp", url: new URL("../garments/mei-archivist/waistcoat-buttons.garment", import.meta.url).href },
    { slug: "botanical-sprigs", piece: "sprigs", url: new URL("../garments/mei-archivist/botanical-sprigs.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/mei-archivist/gathered-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/mei-archivist/cuff-buttons.garment", import.meta.url).href },
    { slug: "coral-arm-ribbon", piece: "ribbon", url: new URL("../garments/mei-archivist/coral-arm-ribbon.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mei-archivist/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-archivist/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-archivist/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-mei-archivist.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-mei-archivist-detail.webp", import.meta.url).href;
