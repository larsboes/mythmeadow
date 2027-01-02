// Written by scripts/build-avatar-looks.ts.
export const look = "mei-tea";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "shirtwaist", piece: "blouse", url: new URL("../garments/mei-tea/shirtwaist.garment", import.meta.url).href },
    { slug: "inset-waist", piece: "body", url: new URL("../garments/mei-tea/inset-waist.garment", import.meta.url).href },
    { slug: "set-in-short-sleeves", piece: "sleeves", url: new URL("../garments/mei-tea/set-in-short-sleeves.garment", import.meta.url).href },
    { slug: "dress-fastenings", piece: "clasp", url: new URL("../garments/mei-tea/dress-fastenings.garment", import.meta.url).href },
    { slug: "shoulder-knit", piece: "scarf", url: new URL("../garments/mei-tea/shoulder-knit.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/mei-tea/white-leather-sneakers.garment", import.meta.url).href },
    { slug: "travel-skirt", piece: "skirt", url: new URL("../garments/mei-tea/travel-skirt.garment", import.meta.url).href },
    { slug: "turned-edge", piece: "stitches", url: new URL("../garments/mei-tea/turned-edge.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/mei/bare-legs.part", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/mei-tea/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-tea.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-tea-detail.webp", import.meta.url).href;
