<script lang="ts">
    import guide from "./generated/guide.json";

    // A sketch, not a navigation grid. The coast and the long southern trail need room for touch targets.
    const stops = {
        "Home Farm": [48, 41, "Follow the tracks by the cottage. The golden crop grows just beyond the path."],
        "Willowbank": [49, 58, "Try on a new look at Vale & Hem, then cross to the market court with a friend."],
        "Lantern Reach": [52, 74, "Look for Bellstilt by the stream. A Glowmoth from here can light the mist ahead."],
        "Mistwood": [49, 90, "Watch the shadows for Starowl. A Bramblefox can open the briar gaps."],
        "Orchard Uplands": [66, 32, "Look among the trees for the sun-warmed cider press."],
        "Clover Hollow": [31, 35, "Follow the east lane to find Cobblecoil, then look for the four-leaf hollow stone."],
        "Highland Pines": [47, 24, "Beyond the high pond, the weather changes which companions have an advantage at Cloudwatch Tarn."],
        "Suncrest Ridge": [66, 14, "Find the high shelf and the ridge cairn on the way toward the snowfield."],
        "Whispering Fen": [84, 36, "Take the boardwalk across the wet ground. Listen for movement in the reeds."],
        "Briarwood Vale": [30, 55, "Bring a Bramblefox to open the way to Graft Circle."],
        "Frostpeak Pass": [47, 8, "Climb the stone stairs and bring a Cindernewt to melt the drift."],
        "Saltmarrow Coast": [14, 33, "Find the driftwood beacon and the jetty. The gold buoys mark a passage offshore."],
        "Shellbank": [13, 61, "Befriend a Dewfin to cross from the coast. Look for Sounding Ring on the far side."],
    } as const;

    const places = guide.places.map(name => {
        if (!Object.hasOwn(stops, name)) throw new Error(`The atlas needs an entry for ${name}.`);
        const [x, y, note] = stops[name as keyof typeof stops];
        return { name, x, y, note };
    });
</script>

<fieldset>
    <legend>Choose a numbered stop to read its field note.</legend>
    <div class="paper">
        <svg viewBox="0 0 400 400" aria-hidden="true">
            <defs>
                <pattern id="waves" width="31" height="22" patternUnits="userSpaceOnUse">
                    <path d="M1 7q6 5 12 0t12 0" fill="none" stroke="#77aba5" stroke-width="1.5" />
                </pattern>
                <g id="tree"><path d="M0 0v7" stroke="#745c37" stroke-width="2"/><path d="M0 -19l-7 12h3L-9 1H9L4 -7h3Z" fill="#32684e"/></g>
                <g id="copse"><use href="#tree" x="-7"/><use href="#tree" x="6" y="6"/><use href="#tree" x="9" y="-7"/></g>
                <g id="peak"><path d="M-25 8L0 -29L24 8Z" fill="#89988d"/><path d="M-14 -8L0 -29L12 -10L4 -13L0 -6L-6 -12Z" fill="#fffbed"/></g>
                <g id="cottage"><path d="M-9 0v-12l9 -9l9 9v12Z" fill="#fff0bd"/><path d="M-13 -10l13 -14l13 14h-5l-8 -8l-8 8Z" fill="#aa482e"/><path d="M0 0v-7" stroke="#703f2e" stroke-width="5"/></g>
            </defs>
            <rect width="400" height="400" fill="url(#waves)" />
            <path d="M145 42 Q157 -8 213 17T298 50Q332 61 316 97Q407 119 365 187Q334 221 272 203Q262 234 283 281Q294 320 249 337Q239 404 169 377Q137 359 149 311Q114 297 151 263Q68 260 91 188Q18 175 33 120Q56 74 119 95Z M23 224Q56 196 80 239T32 272Z" stroke="#f8e6ab" stroke-width="9" fill="#b9c982"/>
            <path d="M145 42Q157 -8 213 17T298 50L243 89L190 67L138 78Z" fill="#e0e0cb"/>
            <path d="M234 34Q219 110 248 142T231 199Q198 231 233 270T259 330" fill="none" stroke="#7ab8b8" stroke-width="9"/>
            <path d="M182 21Q189 104 192 164T196 232L208 296L196 360M56 132L124 140L192 164L264 128L336 144M124 140L120 220M188 96L264 56L264 128" fill="none" stroke="#fff1bc" stroke-width="4" stroke-dasharray="5 4"/>
            {#each [[151,56],[221,62],[286,70]] as [x,y]}<use href="#peak" {x} {y}/>{/each}
            {#each [[87,122],[148,112],[215,113],[265,99],[308,152],[103,169],[131,190],[171,195],[264,175],[309,182],[139,242],[225,254],[169,291],[232,330],[176,337],[209,380]] as [x,y]}
                <use href="#copse" {x} {y}/>
            {/each}
            {#each [[168,150],[168,224],[177,237],[237,299]] as [x,y]}<use href="#cottage" {x} {y}/>{/each}
            <g transform="translate(338 313)">
                <circle r="23" stroke="#32665c" fill="none"/>
                <path d="M0 -33L6 -6L31 0L6 6L0 33L-6 6L-31 0L-6 -6Z" fill="#fff3cd"/>
                <path d="M0 -33L6 -6L0 0L-6 -6Z" fill="#ad432b"/>
                <text y="-40" text-anchor="middle" fill="#184d40">N</text>
            </g>
        </svg>
        {#each places as place, i}
            <label style:left="{place.x}%" style:top="{place.y}%">
                <input type="radio" name="district" aria-label={place.name} aria-describedby="note-{i}" checked={i === 0} />
                <span>{i + 1}</span>
            </label>
            <div class="note">
                <small>Stop {i + 1} of {places.length}</small>
                <h3>{place.name}</h3>
                <p id="note-{i}">{place.note}</p>
            </div>
        {/each}
    </div>
</fieldset>

<style>
    fieldset { border: 0; min-width: 0; padding: 0; margin: 0; }
    legend { padding: 0; margin-bottom: 1.5rem; }
    .paper { display: grid; grid-template-columns: min(54%, 35rem) 1fr; gap: 2rem 8%; }
    svg { grid-area: 1 / 1; display: block; width: 100%; background: #a7d5ce; box-shadow: 0 0 0 4px #fdf2d5, 0 0 0 5px #997d49; }
    label { grid-area: 1 / 1; position: relative; align-self: start; transform: translate(-50%, -50%); width: clamp(2rem, 11%, 3rem); aspect-ratio: 1; display: grid; place-items: center; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; cursor: pointer; margin: 0; opacity: 0; }
    span { display: grid; place-items: center; width: 78%; aspect-ratio: 1; background: var(--pine); color: white; font: bold 0.94rem Georgia, serif; border-radius: 50%; border: 2px solid #fffbe8; box-shadow: 0 2px 3px #26402a60; }
    input:checked + span { background: #a53d25; scale: 1.23; }
    input:focus-visible + span, input:hover + span { outline: 3px solid #462d1f; outline-offset: 3px; }
    .note { display: none; grid-area: 1 / 2; align-self: center; }
    label:has(:checked) + .note { display: block; }
    h3 { margin: 0.5rem 0 1rem; font-size: clamp(1.7rem, 3.2vw, 3rem); }
    @media (max-width: 46rem) {
        .paper { grid-template-columns: minmax(0, 1fr); width: min(100%, 28rem); margin: auto; }
        .note { grid-area: 2 / 1; }
    }
</style>
