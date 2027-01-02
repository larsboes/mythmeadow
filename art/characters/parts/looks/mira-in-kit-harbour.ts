// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-kit-harbour";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "mariner-knit", piece: "blouse", url: new URL("../garments/kit-harbour/mariner-knit.garment", import.meta.url).href },
    { slug: "breton-stripes", piece: "scarf", url: new URL("../garments/kit-harbour/breton-stripes.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-harbour/compass-brooch.garment", import.meta.url).href },
    { slug: "cap-sleeves", piece: "sleeves", url: new URL("../garments/kit-harbour/cap-sleeves.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-harbour/pressed-twill.garment", import.meta.url).href },
    { slug: "brass-belt-loop", piece: "clasp", url: new URL("../garments/kit-harbour/brass-belt-loop.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mira/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/kit-harbour/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-kit-harbour.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-kit-harbour-detail.webp", import.meta.url).href;
