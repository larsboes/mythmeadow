// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-mira-promenade";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "ink-jersey", piece: "blouse", url: new URL("../garments/mira-promenade/ink-jersey.garment", import.meta.url).href },
    { slug: "bound-boat-neck", piece: "collar", url: new URL("../garments/mira-promenade/bound-boat-neck.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "high-waist", piece: "body", url: new URL("../garments/mira-promenade/high-waist.garment", import.meta.url).href },
    { slug: "enamel-fastening", piece: "clasp", url: new URL("../garments/mira-promenade/enamel-fastening.garment", import.meta.url).href },
    { slug: "knife-pleats", piece: "skirt", url: new URL("../garments/mira-promenade/knife-pleats.garment", import.meta.url).href },
    { slug: "hem-stitches", piece: "stitches", url: new URL("../garments/mira-promenade/hem-stitches.garment", import.meta.url).href },
    { slug: "thighs", piece: "leg", own: true, url: new URL("../own/kit/thighs.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-promenade/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-promenade/ankle-trim.garment", import.meta.url).href },
    { slug: "ribbed-stockings", piece: "leg", url: new URL("../garments/mira-promenade/ribbed-stockings.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-mira-promenade.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-mira-promenade-detail.webp", import.meta.url).href;
