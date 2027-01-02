// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-rowan-ridge";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "waxed-twill", piece: "jacket", url: new URL("../garments/rowan-ridge/waxed-twill.garment", import.meta.url).href },
    { slug: "corduroy-and-piping", piece: "sprigs", url: new URL("../garments/rowan-ridge/corduroy-and-piping.garment", import.meta.url).href },
    { slug: "antique-brass", piece: "clasp", url: new URL("../garments/rowan-ridge/antique-brass.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/rowan-ridge/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/rowan-ridge/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands-2.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-ridge/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-ridge/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-ridge/bootlaces-and-hardware.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-rowan-ridge.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-rowan-ridge-detail.webp", import.meta.url).href;
