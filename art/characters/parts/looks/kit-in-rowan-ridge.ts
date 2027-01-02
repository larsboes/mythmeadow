// Written by scripts/build-avatar-looks.ts.
export const look = "kit-in-rowan-ridge";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/kit/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/kit/eyes-and-expression.part", import.meta.url).href },
    { slug: "auburn-curls", piece: "body", own: true, url: new URL("../own/kit/auburn-curls-5.part", import.meta.url).href },
    { slug: "loose-ringlets", piece: "tresses", own: true, url: new URL("../own/kit/loose-ringlets.part", import.meta.url).href },
    { slug: "bronze-spectacles", piece: "body", own: true, url: new URL("../own/kit/bronze-spectacles.part", import.meta.url).href },
    { slug: "waxed-twill", piece: "jacket", url: new URL("../garments/rowan-ridge/waxed-twill.garment", import.meta.url).href },
    { slug: "corduroy-and-piping", piece: "sprigs", url: new URL("../garments/rowan-ridge/corduroy-and-piping.garment", import.meta.url).href },
    { slug: "antique-brass", piece: "clasp", url: new URL("../garments/rowan-ridge/antique-brass.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/rowan-ridge/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/rowan-ridge/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/kit/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-ridge/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-ridge/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-ridge/bootlaces-and-hardware.garment", import.meta.url).href },
] as const;
export const paintUrl = new URL("./kit-in-rowan-ridge.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/kit-in-rowan-ridge-detail.webp", import.meta.url).href;
