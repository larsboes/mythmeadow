<script lang="ts">
    import guide from "#lib/generated/guide.json";
    import farm from "#lib/generated/farm.webp";
    import cast from "#lib/generated/cast.webp";
    import Valley from "#lib/Valley.svelte";
    import Sprig from "#lib/Sprig.svelte";
    import "./guide.css";

    const repo = "https://github.com/larsboes/mythmeadow";
    const files = repo + "/blob/main";
    const outfits: Record<string, string> = {
        Rowan: "A straw hat for the orchard",
        Jun: "A blue jacket for the trail",
        Mira: "A light dress for the creek",
        Kit: "A beret and round glasses",
        Ren: "A green coat for the harvest",
        Mei: "A plum jacket for the archive",
        Linnea: "A sea-glass clip for the coast",
    };
    const pictures = import.meta.glob<string>("/src/lib/generated/*.webp", { eager: true, import: "default" });
    function sprite(key: string) {
        const image = pictures[`/src/lib/generated/${key}.webp`];
        if (!image) throw new Error(`Missing guide illustration: ${key}`);
        return image;
    }
</script>

<svelte:head>
    <title>Mythmeadow · A field guide to the valley</title>
    <meta name="description" content="Take your first walk from Home Farm, find creatures across the valley and learn how to share a farm with friends in Mythmeadow." />
</svelte:head>

<header id="top">
    <a class="skip" href="#main">Skip to the guide</a>
    <nav class="wrap" aria-label="Field guide">
        <a class="wordmark" href="#top"><Sprig /> Mythmeadow</a>
        <a href="#valley">Map</a>
        <a href="#creatures">Creatures</a>
        <a href="#cast">Cast</a>
        <a href="#journal">Journal</a>
    </nav>
</header>

<main id="main">
    <div class="cover">
        <div class="wrap lead">
            <div class="intro">
                <p class="eyebrow">A co-op farm for your browser</p>
                <h1>Mythmeadow</h1>
                <p>Something left tracks by the cottage. Tend your first crop, follow the trail and see who comes to visit.</p>
                <a class="button" href="#play">How to play <span aria-hidden="true">↘</span></a>
                <a class="tour" href="#valley">Explore the valley</a>
            </div>
            <figure>
                <div class="print"><img src={farm} width="1440" height="864" alt="Iona by the red-roofed cottage, above the flower-lined paths at Home Farm" fetchpriority="high" /></div>
                <img class="visitor" src={sprite("rillkin")} alt="A rillkin" width="176" height="192" />
                <figcaption>Home Farm · Morning</figcaption>
            </figure>
        </div>
    </div>

    <section class="wrap start" aria-labelledby="morning">
        <div><p class="eyebrow">The Waking Valley</p><h2 id="morning">Your first morning</h2></div>
        <ol>
            {#each guide.steps as step}
                <li>{step}</li>
            {/each}
        </ol>
    </section>

    <section class="atlas" id="valley" aria-labelledby="map-title">
        <div class="wrap">
            <p class="eyebrow">The traveller’s atlas</p>
            <h2 id="map-title">Beyond the farm gate</h2>
            <Valley />
        </div>
    </section>

    <section class="wrap" id="creatures" aria-labelledby="species-title">
        <p class="eyebrow">Field notes</p>
        <h2 id="species-title">Who made those tracks?</h2>
        <p>Some companions live in the wild. Others hatch at the farm or wait for you in an arena.</p>
        <ul class="bestiary">
            {#each guide.creatures as creature, i}
                <li>
                    <img width="176" height="192" loading="lazy" src={sprite(creature.key)} alt="" />
                    <div>
                        <small>{String(i + 1).padStart(2, "0")} · {creature.affinity}</small>
                        <h3>{creature.name}</h3>
                        <p>{creature.habitat}</p>
                        <small>{creature.note}</small>
                    </div>
                </li>
            {/each}
        </ul>
        <a href="{files}/docs/playing.md#explore-the-valley">Training, hatching and exploring →</a>
    </section>

    <section class="wrap" id="cast" aria-labelledby="cast-title">
        <p class="eyebrow">The wardrobe</p>
        <h2 id="cast-title">Who will you be?</h2>
        <ul class="cast" style:--count={guide.people.length}>
            {#each guide.people as person, i}
                <li>
                    <span style:--position="{100 * i / (guide.people.length - 1)}%" style:background-image="url({cast})"></span>
                    <h3>{person.name}</h3><small>{person.role}</small>
                    <p>{outfits[person.name]}</p>
                </li>
            {/each}
        </ul>
        <a href="{files}/docs/playing.md#controls-and-outfits">Choose a look and change outfits →</a>
    </section>

    <section class="band" id="play" aria-labelledby="play-title">
        <div class="wrap split">
            <div><p class="eyebrow">How to play</p><h2 id="play-title">Share a farm</h2><Sprig /></div>
            <div>
                <h3>Starting your own?</h3>
                <p>Start the game on your computer. Open the local address in your browser, choose a character and select <strong>Create farm</strong>.</p>
                <a href="{repo}#quick-start">Local setup →</a>
                <h3>Bringing friends?</h3>
                <p>Use a server everyone can reach. Choose <strong>Menu → Go online</strong> if you’re playing solo. Then choose <strong>Copy invite</strong>. Friends need only the link and a browser.</p>
                <a href="{files}/docs/playing.md#co-op-and-saves">Invites and saves →</a>
                <a href="{files}/docs/hosting.md">Hosting →</a>
            </div>
        </div>
    </section>

    <section class="wrap split" id="journal" aria-labelledby="journal-title">
        <div><p class="eyebrow">Development journal</p><h2 id="journal-title">From the valley</h2></div>
        <div>
            {#each guide.releases as release}
                <article>
                    <h3>Version {release.version} <time datetime={release.date}>{release.date}</time></h3>
                    <ul>{#each release.notes as note}<li>{note}</li>{/each}</ul>
                </article>
            {/each}
            <a href="{files}/CHANGELOG.md">Read all release notes →</a>
        </div>
    </section>
</main>

<footer class="wrap">
    <a class="wordmark" href="#top"><Sprig /> Back to the farm</a>
    <a href={repo}>GitHub</a>
    <a href="{files}/NOTICE.md">Credits</a>
    <a href="{files}/LICENSE-ART.md">Art · CC BY-NC-SA 4.0</a>
</footer>
