// Written by scripts/build-avatar-looks.ts.
export const look = "mei-camellia";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "collarless-tweed-jacket", piece: "jacket", url: new URL("../garments/mei-camellia/collarless-tweed-jacket.garment", import.meta.url).href },
    { slug: "shell-fastenings", piece: "clasp", url: new URL("../garments/mei-camellia/shell-fastenings.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/mei-camellia/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/mei-camellia/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/mei-camellia/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-camellia/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-camellia/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands-2.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-camellia/trench-sleeves.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", url: new URL("../garments/mei-camellia/gold-barrettes.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-camellia.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-camellia-detail.webp", import.meta.url).href;
