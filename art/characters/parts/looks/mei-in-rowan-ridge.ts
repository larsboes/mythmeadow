// Written by scripts/build-avatar-looks.ts.
export const look = "mei-in-rowan-ridge";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/mei/complexion-2.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/mei/eyes-and-expression.part", import.meta.url).href },
    { slug: "swept-part", piece: "body", own: true, url: new URL("../own/mei/swept-part.part", import.meta.url).href },
    { slug: "silk-lengths", piece: "tresses", own: true, url: new URL("../own/mei/silk-lengths-4.part", import.meta.url).href },
    { slug: "waxed-twill", piece: "jacket", url: new URL("../garments/rowan-ridge/waxed-twill.garment", import.meta.url).href },
    { slug: "corduroy-and-piping", piece: "sprigs", url: new URL("../garments/rowan-ridge/corduroy-and-piping.garment", import.meta.url).href },
    { slug: "antique-brass", piece: "clasp", url: new URL("../garments/rowan-ridge/antique-brass.garment", import.meta.url).href },
    { slug: "scout-sleeves", piece: "sleeves", url: new URL("../garments/rowan-ridge/scout-sleeves.garment", import.meta.url).href },
    { slug: "ribbed-cuffs", piece: "sleeves", url: new URL("../garments/rowan-ridge/ribbed-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/mei/arms-and-hands.part", import.meta.url).href },
    { slug: "pressed-twill", piece: "leg", url: new URL("../garments/rowan-ridge/pressed-twill.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/rowan-ridge/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/rowan-ridge/bootlaces-and-hardware.garment", import.meta.url).href },
    { slug: "gold-barrettes", piece: "pins", own: true, url: new URL("../own/mei/gold-barrettes.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./mei-in-rowan-ridge.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/mei-in-rowan-ridge-detail.webp", import.meta.url).href;
