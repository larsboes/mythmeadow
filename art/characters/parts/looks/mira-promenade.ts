// Written by scripts/build-avatar-looks.ts.
export const look = "mira-promenade";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mira/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mira/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-hair", piece: "body", own: true, url: new URL("../own/mira/swept-hair.part", import.meta.url).href },
    { slug: "ink-jersey", piece: "blouse", url: new URL("../garments/mira-promenade/ink-jersey.garment", import.meta.url).href },
    { slug: "bound-boat-neck", piece: "collar", url: new URL("../garments/mira-promenade/bound-boat-neck.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mira/arms-and-hands-2.part", import.meta.url).href },
    { slug: "high-waist", piece: "body", url: new URL("../garments/mira-promenade/high-waist.garment", import.meta.url).href },
    { slug: "enamel-fastening", piece: "clasp", url: new URL("../garments/mira-promenade/enamel-fastening.garment", import.meta.url).href },
    { slug: "knife-pleats", piece: "skirt", url: new URL("../garments/mira-promenade/knife-pleats.garment", import.meta.url).href },
    { slug: "hem-stitches", piece: "stitches", url: new URL("../garments/mira-promenade/hem-stitches.garment", import.meta.url).href },
    { slug: "thighs", piece: "leg", own: true, url: new URL("../own/mira/thighs.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mira-promenade/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mira-promenade/ankle-trim.garment", import.meta.url).href },
    { slug: "braid", piece: "braid", own: true, url: new URL("../own/mira/braid-2.part", import.meta.url).href },
    { slug: "marigold-bow", piece: "braid", url: new URL("../garments/mira-promenade/marigold-bow.garment", import.meta.url).href },
    { slug: "loose-waves", piece: "waves", own: true, url: new URL("../own/mira/loose-waves.part", import.meta.url).href },
    { slug: "ribbed-stockings", piece: "stocking", url: new URL("../garments/mira-promenade/ribbed-stockings.garment", import.meta.url).href },
    { slug: "tall-riding-boots", piece: "shaft", url: new URL("../garments/mira-promenade/tall-riding-boots.garment", import.meta.url).href },
    { slug: "straw-boater-and-folded-shades", piece: "hat", url: new URL("../garments/mira-promenade/straw-boater-and-folded-shades.garment", import.meta.url).href },
    { slug: "crossbody-bag", piece: "bag", url: new URL("../garments/mira-promenade/crossbody-bag.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mira-promenade.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mira-promenade-detail.webp", import.meta.url).href;
