// Written by scripts/build-avatar-looks.ts.
export const look = "jun-in-mei-faire";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/jun/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/jun/eyes-and-expression.part", import.meta.url).href },
    { slug: "scout-hair", piece: "body", own: true, url: new URL("../own/jun/scout-hair.part", import.meta.url).href },
    { slug: "coral-cardigan", piece: "blouse", url: new URL("../garments/mei-faire/coral-cardigan.garment", import.meta.url).href },
    { slug: "tucked-linen", piece: "body", url: new URL("../garments/mei-faire/tucked-linen.garment", import.meta.url).href },
    { slug: "brass-buttons", piece: "clasp", url: new URL("../garments/mei-faire/brass-buttons.garment", import.meta.url).href },
    { slug: "cardigan-wheat", piece: "sprigs", url: new URL("../garments/mei-faire/cardigan-wheat.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/mei-faire/gathered-sleeves.garment", import.meta.url).href },
    { slug: "scalloped-linen", piece: "arm", url: new URL("../garments/mei-faire/scalloped-linen.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/mei-faire/cuff-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/jun/arms-and-hands.part", import.meta.url).href },
    { slug: "plum-sash", piece: "body", url: new URL("../garments/mei-faire/plum-sash.garment", import.meta.url).href },
    { slug: "fluted-skirt", piece: "skirt", url: new URL("../garments/mei-faire/fluted-skirt.garment", import.meta.url).href },
    { slug: "wheat-border", piece: "stitches", url: new URL("../garments/mei-faire/wheat-border.garment", import.meta.url).href },
    { slug: "legs", piece: "leg", own: true, url: new URL("../own/jun/legs.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-faire/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-faire/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./jun-in-mei-faire.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/jun-in-mei-faire-detail.webp", import.meta.url).href;
