// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-fjord";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "cashmere-pullover", piece: "tunic", url: new URL("../garments/linnea-fjord/cashmere-pullover.garment", import.meta.url).href },
    { slug: "collar-fasteners", piece: "clasp", url: new URL("../garments/linnea-fjord/collar-fasteners.garment", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/linnea-fjord/pressed-twill.garment", import.meta.url).href },
    { slug: "curved-heels", piece: "boot", url: new URL("../garments/linnea-fjord/curved-heels.garment", import.meta.url).href },
    { slug: "ankle-trim", piece: "boot", url: new URL("../garments/linnea-fjord/ankle-trim.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands.part", import.meta.url).href },
    { slug: "trench-sleeves", piece: "sleeves", url: new URL("../garments/linnea-fjord/trench-sleeves.garment", import.meta.url).href },
    { slug: "center-part", piece: "smooth", own: true, url: new URL("../own/linnea/center-part-2.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-5.part", import.meta.url).href },
    { slug: "pearl-clip", piece: "clip", url: new URL("../garments/linnea-fjord/pearl-clip.garment", import.meta.url).href },
    { slug: "auburn-curls", piece: "ringlets", own: true, url: new URL("../own/linnea/auburn-curls.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "waves", own: true, url: new URL("../own/linnea/loose-ringlets.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-fjord.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-fjord-detail.webp", import.meta.url).href;
