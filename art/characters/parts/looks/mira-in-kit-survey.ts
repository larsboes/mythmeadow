// Written by scripts/build-avatar-looks.ts.
export const look = "mira-in-kit-survey";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-4.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "braid", piece: "body", own: true, url: new URL("../own/mira/braid.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "body", own: true, hairTrim: true, url: new URL("../own/mira/marigold-bow.part", import.meta.url).href },
    { slug: "checked-waistcoat", piece: "vest", url: new URL("../garments/kit-survey/checked-waistcoat.garment", import.meta.url).href },
    { slug: "wine-piping", piece: "sprigs", url: new URL("../garments/kit-survey/wine-piping.garment", import.meta.url).href },
    { slug: "vest-buttons", piece: "clasp", url: new URL("../garments/kit-survey/vest-buttons.garment", import.meta.url).href },
    { slug: "linen-and-cravat", piece: "body", url: new URL("../garments/kit-survey/linen-and-cravat.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-survey/compass-brooch.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/kit-survey/gathered-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/kit-survey/cuff-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands.part", import.meta.url).href },
    { slug: "diagonal-harness", piece: "body", url: new URL("../garments/kit-survey/diagonal-harness.garment", import.meta.url).href },
    { slug: "leather-map-case", piece: "case", url: new URL("../garments/kit-survey/leather-map-case.garment", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/kit-survey/cargo-trousers.garment", import.meta.url).href },
    { slug: "bare-ankles", piece: "leg", own: true, url: new URL("../own/mira/bare-ankles.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-survey/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-survey/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-in-kit-survey.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-in-kit-survey-detail.webp", import.meta.url).href;
