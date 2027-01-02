// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-kit-harbour";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "mariner-knit", piece: "blouse", url: new URL("../garments/kit-harbour/mariner-knit.garment", import.meta.url).href },
    { slug: "breton-stripes", piece: "scarf", url: new URL("../garments/kit-harbour/breton-stripes.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-harbour/compass-brooch.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/kit-harbour/cap-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-harbour/pressed-twill.garment", import.meta.url).href },
    { slug: "brass-belt-loop", piece: "clasp", url: new URL("../garments/kit-harbour/brass-belt-loop.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/linnea/bare-legs-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/kit-harbour/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-kit-harbour.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-kit-harbour-detail.webp", import.meta.url).href;
