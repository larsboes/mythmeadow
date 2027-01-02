// Written by scripts/build-avatar-looks.ts.
export const look = "mei-gallery";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths.part", import.meta.url).href },
    { slug: "draped-silk", piece: "blouse", url: new URL("../garments/mei-gallery/draped-silk.garment", import.meta.url).href },
    { slug: "silk-facing", piece: "sprigs", url: new URL("../garments/mei-gallery/silk-facing.garment", import.meta.url).href },
    { slug: "gathered-sleeves", piece: "sleeves", url: new URL("../garments/mei-gallery/gathered-sleeves.garment", import.meta.url).href },
    { slug: "cuff-buttons", piece: "studs", url: new URL("../garments/mei-gallery/cuff-buttons.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands.part", import.meta.url).href },
    { slug: "aubergine-fan-skirt", piece: "skirt", url: new URL("../garments/mei-gallery/aubergine-fan-skirt.garment", import.meta.url).href },
    { slug: "woven-hem", piece: "stitches", url: new URL("../garments/mei-gallery/woven-hem.garment", import.meta.url).href },
    { slug: "plum-silk-waistband", piece: "body", url: new URL("../garments/mei-gallery/plum-silk-waistband.garment", import.meta.url).href },
    { slug: "gold-fan-clasp", piece: "clasp", url: new URL("../garments/mei-gallery/gold-fan-clasp.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs.part", import.meta.url).href },
    { slug: "leg", piece: "leg", own: true, url: new URL("../own/mei/leg.part", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-gallery/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-gallery/ankle-trim.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/mei-gallery/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-gallery.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-gallery-detail.webp", import.meta.url).href;
