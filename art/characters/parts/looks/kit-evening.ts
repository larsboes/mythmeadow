// Written by scripts/build-avatar-looks.ts.
export const look = "kit-evening";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-3.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-evening/bronze-spectacles.garment", import.meta.url).href },
    { slug: "checked-waistcoat", piece: "vest", url: new URL("../garments/kit-evening/checked-waistcoat.garment", import.meta.url).href },
    { slug: "wine-piping", piece: "sprigs", url: new URL("../garments/kit-evening/wine-piping.garment", import.meta.url).href },
    { slug: "vest-buttons", piece: "clasp", url: new URL("../garments/kit-evening/vest-buttons.garment", import.meta.url).href },
    { slug: "linen-and-cravat", piece: "body", url: new URL("../garments/kit-evening/linen-and-cravat.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-evening/compass-brooch.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/kit-evening/gathered-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/kit-evening/cuff-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands-2.part", import.meta.url).href },
    { slug: "diagonal-harness", piece: "body", url: new URL("../garments/kit-evening/diagonal-harness.garment", import.meta.url).href },
    { slug: "leather-map-case", piece: "case", url: new URL("../garments/kit-evening/leather-map-case.garment", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/kit-evening/cargo-trousers.garment", import.meta.url).href },
    { slug: "bare-ankles", piece: "leg", own: true, url: new URL("../own/kit/bare-ankles.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-evening/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-evening/ankle-trim.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/kit-evening/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-evening.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-evening-detail.webp", import.meta.url).href;
