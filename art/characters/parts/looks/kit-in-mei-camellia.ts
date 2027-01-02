// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-mei-camellia";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets-10.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "collarless-tweed-jacket", piece: "jacket", url: new URL("../garments/mei-camellia/collarless-tweed-jacket.garment", import.meta.url).href },
    { slug: "shell-fastenings", piece: "clasp", url: new URL("../garments/mei-camellia/shell-fastenings.garment", import.meta.url).href },
    { slug: "charcoal-tights", piece: "leg", url: new URL("../garments/mei-camellia/charcoal-tights.garment", import.meta.url).href },
    { slug: "rose-tweed-skirt", piece: "skirt", url: new URL("../garments/mei-camellia/rose-tweed-skirt.garment", import.meta.url).href },
    { slug: "hem-braid", piece: "stitches", url: new URL("../garments/mei-camellia/hem-braid.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/mei-camellia/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/mei-camellia/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/mei-camellia/trench-sleeves.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-mei-camellia.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-mei-camellia-detail.webp", import.meta.url).href;
