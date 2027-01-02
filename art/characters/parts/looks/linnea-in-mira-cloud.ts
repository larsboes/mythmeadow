// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-mira-cloud";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-2.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/mira-cloud/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/mira-cloud/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/mira-cloud/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/linnea/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mira-cloud/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mira-cloud/trench-sleeves.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-mira-cloud.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-mira-cloud-detail.webp", import.meta.url).href;
