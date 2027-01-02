// Written by scripts/build-avatar-looks.ts.
export const look = "kit-harbour";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-harbour/bronze-spectacles.garment", import.meta.url).href },
    { slug: "mariner-knit", piece: "blouse", url: new URL("../garments/kit-harbour/mariner-knit.garment", import.meta.url).href },
    { slug: "breton-stripes", piece: "scarf", url: new URL("../garments/kit-harbour/breton-stripes.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-harbour/compass-brooch.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/kit-harbour/cap-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-harbour/pressed-twill.garment", import.meta.url).href },
    { slug: "brass-belt-loop", piece: "clasp", url: new URL("../garments/kit-harbour/brass-belt-loop.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/kit/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/kit-harbour/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-harbour.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-harbour-detail.webp", import.meta.url).href;
