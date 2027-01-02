// Written by scripts/build-avatar-looks.ts.
export const look = "ren-in-mei-gallery";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/ren/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/ren/eyes-and-expression.part", import.meta.url).href },
    { slug: "apprentice-hair", piece: "body", own: true, url: new URL("../own/ren/apprentice-hair.part", import.meta.url).href },
    { slug: "draped-silk", piece: "blouse", url: new URL("../garments/mei-gallery/draped-silk.garment", import.meta.url).href },
    { slug: "silk-facing", piece: "sprigs", url: new URL("../garments/mei-gallery/silk-facing.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/mei-gallery/gathered-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/mei-gallery/cuff-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/ren/arms-and-hands.part", import.meta.url).href },
    { slug: "aubergine-fan-skirt", piece: "skirt", url: new URL("../garments/mei-gallery/aubergine-fan-skirt.garment", import.meta.url).href },
    { slug: "woven-hem", piece: "stitches", url: new URL("../garments/mei-gallery/woven-hem.garment", import.meta.url).href },
    { slug: "plum-silk-waistband", piece: "body", url: new URL("../garments/mei-gallery/plum-silk-waistband.garment", import.meta.url).href },
    { slug: "gold-fan-clasp", piece: "clasp", url: new URL("../garments/mei-gallery/gold-fan-clasp.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/ren/bare-legs-2.part", import.meta.url).href },
    { slug: "leg", piece: "leg", own: true, url: new URL("../own/ren/leg.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-gallery/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-gallery/ankle-trim.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./ren-in-mei-gallery.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/ren-in-mei-gallery-detail.webp", import.meta.url).href;
