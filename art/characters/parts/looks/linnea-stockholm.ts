// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-stockholm";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-2.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/linnea-stockholm/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-stockholm/collar-fasteners.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-stockholm/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-stockholm/turned-edge.garment", import.meta.url).href },
    { slug: "tights", piece: "leg", url: new URL("../garments/linnea-stockholm/tights.garment", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-stockholm/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-stockholm/trench-sleeves.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", url: new URL("../garments/linnea-stockholm/sea-glass-barrette.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-stockholm.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-stockholm-detail.webp", import.meta.url).href;
