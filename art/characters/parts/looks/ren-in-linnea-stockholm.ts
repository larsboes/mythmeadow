// Written by scripts/build-avatar-looks.ts.
export const look = "ren-in-linnea-stockholm";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "rose-tweed-jacket", piece: "jacket", url: new URL("../garments/linnea-stockholm/rose-tweed-jacket.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-stockholm/collar-fasteners.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/linnea-stockholm/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/linnea-stockholm/turned-edge.garment", import.meta.url).href },
    { slug: "tights", piece: "leg", url: new URL("../garments/linnea-stockholm/tights.garment", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/linnea-stockholm/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-stockholm/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-in-linnea-stockholm.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-in-linnea-stockholm-detail.webp", import.meta.url).href;
