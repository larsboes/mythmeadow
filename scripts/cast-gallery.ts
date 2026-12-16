import type { Result } from "./cast-review";

const escape = Bun.escapeHTML;

function card(row: Result) {
    const image = (file: string, label: string) => {
        const src = `${row.id}/${file}.png`;
        return `<a href="${src}"><img loading="lazy" src="${src}" alt="${escape(row.character)} · ${label}"><span>${label}</span></a>`;
    };
    const caption = row.sameOutfit ? "Original outfit" : "Illustrated reference · different outfit";
    return `<article id="${row.id}">
<header><h3>${escape(row.title)}</h3><span>${row.fitted ? "Blender" : "Illustrated"} · ${escape(row.mesh)}</span></header>
${row.error ? `<p class="error">Capture failed: ${escape(row.error)}</p>` : `
<div class="comparison">${image("reference", caption)}${image("dressing-front", "Front")}${row.stills ? image("dressing-three-quarter", "Three-quarter") : image("portrait", "Portrait")}</div>
<div class="strip">${row.stills ? "" : image("portrait-left-profile", "Left profile") + image("portrait-right-profile", "Right profile")}
${row.stills ? "" : image("dressing-three-quarter", "Three-quarter")}${image("dressing-back", "Back")}</div>
<details><summary>${row.stills ? "Stills, side views" : "Motion, side views"} and draw trace</summary>
${row.stills ? "" : `<video controls playsinline preload="none" poster="${row.id}/story-walk.png" src="${row.id}/motion.webm"></video>`}
<div class="strip">${image("story-rest", "Rest")}${image("story-walk", "Walk")}${image("story-sprint", "Sprint")}</div>
<div class="strip">${image("dressing-left", "Left")}${image("dressing-right", "Right")}
${row.stills ? "" : image("portrait-left-three-quarter", "Left turn") + image("portrait-right-three-quarter", "Right turn")}</div>
<a href="${row.id}/evidence.json">View draw trace</a></details>`}
</article>`;
}

/** Relative links keep the gallery portable as one directory. No web server or remote assets. */
export function gallery(results: Result[], planned: number) {
    const groups = Object.groupBy(results, row => row.character);
    const count = results.filter(row => !row.error).length;
    return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cast review · Mythmeadow</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:0 4vw 4rem;max-width:76rem;background:#f4efe4;color:#213e34;font:1rem/1.5 system-ui}
h1,h2,h3{font-family:Georgia,serif;margin:0}h1{font-size:clamp(2rem,5vw,3rem);margin-top:1.6rem}
h2{font-size:2rem;margin:2rem 0 .6rem}h3{font-size:1.45rem}p{margin:.5rem 0 1rem}
nav{display:flex;position:sticky;top:0;gap:.45rem;background:#f4efe4;padding:.6rem 0;overflow:auto}
nav a{padding:.5rem .85rem;color:white;background:#235443;text-decoration:none;border-radius:2rem}
section{scroll-margin-top:5rem}article{background:#fffcf6;padding:clamp(.65rem,2vw,1.3rem);border:1px solid #d5cfbf;border-radius:1rem;margin-bottom:1.3rem}
header{display:flex;align-items:baseline;gap:.35rem 1rem;flex-wrap:wrap;justify-content:space-between}
header span, a span{color:#51665c;font-size:.88rem}a{color:#186145}img,video{display:block;width:100%;border-radius:.5rem}
img{object-fit:contain;aspect-ratio:1;background:#f6efd9}video{margin-bottom:1rem;max-height:70vh;background:#20372c}
.comparison,.strip{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:.7rem;margin:1rem 0}
.strip{grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:1fr}
.strip a,.comparison a{min-width:0;text-decoration:none}a:hover span{text-decoration:underline}
summary{cursor:pointer;padding:.85rem 0;font-weight:600;border-top:1px solid #dedacc}.error{color:#942e25;overflow-wrap:anywhere}
@media(max-width:640px){.comparison,.strip{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,1fr))}
.comparison a:first-child{grid-column:span 2}.comparison a:first-child img{aspect-ratio:1.5}}
</style>
<h1>Cast review</h1><p>${count} of ${planned} captured · Chromium · Storybook Canvas${results.some(row => row.stills) ? " · stills only: no portraits or motion, not a final review" : ""}. Open an image for full size.</p>
<nav aria-label="Characters">${Object.keys(groups).map(name => `<a href="#group-${name}">${escape(name)}</a>`).join("")}</nav>
<main>${Object.entries(groups).map(([name, rows]) =>
    `<section id="group-${name}"><h2>${escape(name)}</h2>${rows!.map(card).join("")}</section>`).join("")}</main></html>`;
}
