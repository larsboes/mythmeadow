// Written by scripts/build-avatar-looks.ts.
export const look = "kit-fjord";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", url: new URL("../garments/kit-fjord/bronze-spectacles.garment", import.meta.url).href },
    { slug: "compass-brooch", piece: "body", url: new URL("../garments/kit-fjord/compass-brooch.garment", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/kit-fjord/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/kit-fjord/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/kit-fjord/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/kit-fjord/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/kit-fjord/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/kit-fjord/trench-sleeves.garment", import.meta.url).href },
    { slug: "center-part", piece: "smooth", own: true, url: new URL("../own/kit/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/kit/brushed-lengths.part", import.meta.url).href },
    { slug: "pearl-clip", piece: "clip", url: new URL("../garments/kit-fjord/pearl-clip.garment", import.meta.url).href },
    { slug: "auburn-curls", piece: "ringlets", own: true, url: new URL("../own/kit/auburn-curls-4.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "waves", own: true, url: new URL("../own/kit/loose-ringlets-4.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-fjord.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-fjord-detail.webp", import.meta.url).href;
