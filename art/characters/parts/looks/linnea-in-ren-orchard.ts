// Written by scripts/build-avatar-looks.ts.
export const look = "linnea-in-ren-orchard";
export const parts = [
    { slug: "complexion", piece: "body", own: true, url: new URL("../own/linnea/complexion-3.part", import.meta.url).href },
    { slug: "eyes-and-expression", piece: "body", own: true, url: new URL("../own/linnea/eyes-and-expression.part", import.meta.url).href },
    { slug: "center-part", piece: "body", own: true, url: new URL("../own/linnea/center-part.part", import.meta.url).href },
    { slug: "brushed-lengths", piece: "tresses", own: true, url: new URL("../own/linnea/brushed-lengths-4.part", import.meta.url).href },
    { slug: "cable-knit-sweater", piece: "body", url: new URL("../garments/ren-orchard/cable-knit-sweater.garment", import.meta.url).href },
    { slug: "chore-jacket", piece: "jacket", url: new URL("../garments/ren-orchard/chore-jacket.garment", import.meta.url).href },
    { slug: "jacket-stitching-and-pin", piece: "sprigs", url: new URL("../garments/ren-orchard/jacket-stitching-and-pin.garment", import.meta.url).href },
    { slug: "jacket-buttons-and-buckle", piece: "clasp", url: new URL("../garments/ren-orchard/jacket-buttons-and-buckle.garment", import.meta.url).href },
    { slug: "jacket-sleeves", piece: "sleeves", url: new URL("../garments/ren-orchard/jacket-sleeves.garment", import.meta.url).href },
    { slug: "rolled-cuffs", piece: "sleeves", url: new URL("../garments/ren-orchard/rolled-cuffs.garment", import.meta.url).href },
    { slug: "arms-and-hands", piece: "arm", own: true, url: new URL("../own/linnea/arms-and-hands-2.part", import.meta.url).href },
    { slug: "orchard-belt", piece: "body", url: new URL("../garments/ren-orchard/orchard-belt.garment", import.meta.url).href },
    { slug: "cargo-trousers", piece: "leg", url: new URL("../garments/ren-orchard/cargo-trousers.garment", import.meta.url).href },
    { slug: "walking-boots", piece: "boot", url: new URL("../garments/ren-orchard/walking-boots.garment", import.meta.url).href },
    { slug: "bootlaces-and-hardware", piece: "boot", url: new URL("../garments/ren-orchard/bootlaces-and-hardware.garment", import.meta.url).href },
    { slug: "sea-glass-barrette", piece: "pins", own: true, url: new URL("../own/linnea/sea-glass-barrette.part", import.meta.url).href },
] as const;
export const paintUrl = new URL("./linnea-in-ren-orchard.paint", import.meta.url).href;
export const detailUrl = new URL("../../meshes/linnea-in-ren-orchard-detail.webp", import.meta.url).href;
