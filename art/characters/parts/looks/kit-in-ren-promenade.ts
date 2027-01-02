// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-ren-promenade";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "cable-knit-sweater", piece: "body", url: new URL("../garments/ren-promenade/cable-knit-sweater.garment", import.meta.url).href },
    { slug: "sage-blouson", piece: "jacket", url: new URL("../garments/ren-promenade/sage-blouson.garment", import.meta.url).href },
    { slug: "zip-piping", piece: "sprigs", url: new URL("../garments/ren-promenade/zip-piping.garment", import.meta.url).href },
    { slug: "zip-pull", piece: "clasp", url: new URL("../garments/ren-promenade/zip-pull.garment", import.meta.url).href },
    { slug: "orchard-belt", piece: "body", url: new URL("../garments/ren-promenade/orchard-belt.garment", import.meta.url).href },
    { slug: "jacket-sleeves", piece: "sleeves", url: new URL("../garments/ren-promenade/jacket-sleeves.garment", import.meta.url).href },
    { slug: "rolled-cuffs", piece: "sleeves", url: new URL("../garments/ren-promenade/rolled-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/ren-promenade/pressed-twill.garment", import.meta.url).href },
    { slug: "bare-legs", piece: "leg", own: true, url: new URL("../own/kit/bare-legs.part", import.meta.url).href },
    { slug: "white-leather-sneakers", piece: "boot", url: new URL("../garments/ren-promenade/white-leather-sneakers.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-ren-promenade.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-ren-promenade-detail.webp", import.meta.url).href;
