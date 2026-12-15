import { characters } from "../../domain/characters";
import { districtArena } from "../../domain/district-arenas";
import { regionLandmarks, Zone } from "../../domain/map";
import { SALTMARROW_JETTY } from "../../domain/regions/coast";
import { Result, type Training } from "../../domain/progression";
import type { StoryState } from "../../domain/story";
import { Market } from "../../domain/valley-events";
import { districtGateTiles, gateInfo } from "../../domain/valley-gates";
import { canTravel, connectedDistricts, districts, valleyAccess, type ValleyPosition } from "../../domain/valley-map";
import { worldMapCanvas } from "../render/world-map";
import { btn, el, setPressed, setText } from "../ui/dom";
import { retainFocus } from "../ui/focus";
import { textList } from "../ui/keyed-list";

type MapSnapshot = {
    zone: number;
    ownSlot: number;
    discovered: number;
    market: number;
    players: { slot: number; zone: number; x?: number; z?: number; appearance: number }[];
    waypoints: { slot: number; zone: number }[];
    ferry: number;
    story: StoryState;
    training: Pick<Training, "result" | "roster">;
};

const compactNames: Partial<Record<number, string>> = {
    [Zone.Farm]: "Farm", [Zone.Willowbank]: "Willow", [Zone.LanternReach]: "Reach", [Zone.Mistwood]: "Mist",
    [Zone.OrchardUplands]: "Orch", [Zone.CloverHollow]: "Clover", [Zone.HighlandPines]: "Pines",
    [Zone.SuncrestRidge]: "Ridge", [Zone.WhisperingFen]: "Fen", [Zone.BriarwoodVale]: "Briar",
    [Zone.FrostpeakPass]: "Pass", [Zone.Coast]: "Coast", [Zone.Shellbank]: "Shell",
};

/** Mount map controls once and update their labels, availability and markers from live room state. */
export function mountValleyMap(
    container: HTMLElement,
    initial: MapSnapshot,
    actions: {
        onTravel: (zone: number) => void;
        onWalkTo: (pos: ValleyPosition) => void;
        onPing: (zone: number) => void;
        onClose: () => void;
    },
) {
    let snapshot = initial;
    let zone = initial.zone;
    let structureKey = "";

    const minX = Math.min(...districts.map((d) => d.origin[0]));
    const minZ = Math.min(...districts.map((d) => d.origin[1]));
    const maxX = Math.max(...districts.map((d) => d.origin[0] + d.size));
    const maxZ = Math.max(...districts.map((d) => d.origin[1] + d.size));
    const spanX = maxX - minX;
    const spanZ = maxZ - minZ;

    const board = el("div", { className: "valley-map-board" });
    const worldCanvas = worldMapCanvas();
    worldCanvas.className = "valley-map-canvas";
    worldCanvas.setAttribute("aria-hidden", "true");
    board.append(worldCanvas);

    // Pins and the canvas use the same stretched world rect, including the center of each tile.
    function placePin(pin: HTMLElement, zone: number, x: number, z: number) {
        const { origin: [ox, oz] } = districts[zone]!;
        pin.style.setProperty("--px", `${((ox + x + 0.5 - minX) / spanX) * 100}%`);
        pin.style.setProperty("--py", `${((oz + z + 0.5 - minZ) / spanZ) * 100}%`);
    }

    function pinAt(className: string, zone: number, x: number, z: number, title: string) {
        const pin = el("span", { className });
        pin.title = title;
        placePin(pin, zone, x, z);
        board.append(pin);
        return pin;
    }

    const linksSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    linksSvg.setAttribute("class", "valley-map-links");
    linksSvg.setAttribute("viewBox", `0 0 ${spanX} ${spanZ}`);
    linksSvg.setAttribute("preserveAspectRatio", "none");

    const drawnEdges = new Set<string>();
    for (let z = 0; z < districts.length; z++) {
        const a = districts[z]!;
        for (const neighbor of connectedDistricts(z)) {
            if (neighbor === z) continue;
            const edgeKey = z < neighbor ? `${z}-${neighbor}` : `${neighbor}-${z}`;
            if (drawnEdges.has(edgeKey)) continue;
            drawnEdges.add(edgeKey);
            const b = districts[neighbor]!;
            const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
            line.setAttribute("x1", String(a.origin[0] + a.size / 2 - minX));
            line.setAttribute("y1", String(a.origin[1] + a.size / 2 - minZ));
            line.setAttribute("x2", String(b.origin[0] + b.size / 2 - minX));
            line.setAttribute("y2", String(b.origin[1] + b.size / 2 - minZ));
            linksSvg.append(line);
        }
    }
    board.append(linksSvg);

    const detailName = el("strong");
    const detailStatus = el("span");
    const gateList = el("ul", { className: "map-gate-list" });
    gateList.setAttribute("aria-label", "Ability gates");
    const updateGates = textList(gateList);
    const go = btn("", () => {
        const { arrival: [x, z] } = districts[zone]!;
        if (canTravel(zone, snapshot.discovered)) actions.onTravel(zone);
        else actions.onWalkTo({ zone, x, z });
        actions.onClose();
    });
    const ping = btn("Ping", () => actions.onPing(zone));
    const ring = btn("", () => {
        const venue = districtArena(zone);
        if (venue) {
            const [x, z] = venue.tile;
            actions.onWalkTo({ zone, x, z });
            actions.onClose();
        }
    });
    const jetty = btn("Walk to jetty", () => {
        const [x, z] = SALTMARROW_JETTY;
        actions.onWalkTo({ zone, x, z });
        actions.onClose();
    });
    const detailActions = el("div", { className: "valley-map-detail-actions" }, go, ping, ring, jetty);
    const detail = el("div", { className: "valley-map-detail" },
        el("div", { className: "valley-map-detail-head" }, detailName, detailStatus, gateList), detailActions);

    function updateDetail(access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster)) {
        const district = districts[zone]!;
        const busy = snapshot.training.result === Result.Active;
        const visitors = snapshot.players
            .filter((p) => p.zone === zone)
            .map((p) => p.slot === snapshot.ownSlot ? "You" : characters[p.appearance]?.name ?? "Friend");
        const pings = snapshot.waypoints
            .filter((w) => w.zone === zone)
            .map((w) => {
                const player = snapshot.players.find(({ slot }) => slot === w.slot);
                return w.slot === snapshot.ownSlot ? "you" : characters[player?.appearance ?? -1]?.name ?? "friend";
            });
        const discovered = canTravel(zone, snapshot.discovered);
        const offshore = zone === Zone.Shellbank;
        retainFocus(detailActions, () => {
            setText(go, discovered ? "Fast travel" : offshore ? "Sail there" : "Walk there");
            go.disabled = zone === snapshot.zone || busy || (offshore && !access.wake);
            const venue = districtArena(zone);
            ring.hidden = !venue;
            if (venue) setText(ring, `Walk to ${venue.name}`);
            ring.disabled = busy || (venue?.rule === "legendary" && !access[venue.gate]);
            jetty.hidden = zone !== Zone.Coast;
            jetty.disabled = busy;
            ping.disabled = busy;
            const label = `Ping ${district.name}`;
            if (ping.getAttribute("aria-label") !== label) ping.setAttribute("aria-label", label);
        }, () => nodes[zone]?.button);
        const status = [
            zone === snapshot.zone ? "Current location" : offshore ? "Offshore from Saltmarrow’s jetty" : discovered ? "Fast travel unlocked" : "Unexplored landmark",
            visitors.length ? `Here: ${visitors.join(", ")}` : "",
            pings.length ? `Ping: ${pings.join(", ")}` : "",
            zone === Zone.Mistwood && snapshot.market === Market.Open ? "Ridge trail open" : "",
        ].filter(Boolean).join(" · ");
        setText(detailName, district.name);
        setText(detailStatus, status);
        const gates = new Set(districtGateTiles[zone]?.map(({ key }) => key));
        gateList.hidden = gates.size === 0;
        updateGates(Array.from(gates, (key) => {
            const { name, ability } = gateInfo[key];
            return { key, label: `${name} · ${access[key] ? "Passable" : "Locked"} · Requires ${ability}` };
        }));
    }

    const nodes = districts.map((district, index) => {
        const badges = el("span", { className: "map-node-meta" });
        const button = btn([
            el("span", { className: "map-node-name", text: district.name }),
            el("span", { className: "map-node-compact", text: compactNames[index] ?? district.name }),
            badges,
        ], () => {
            zone = index;
            nodes.forEach(({ button }, i) => setPressed(button, i === zone));
            updateDetail();
        }, {
            className: "map-region-node", title: district.name,
            pressed: index === zone,
        });
        button.style.setProperty("--mx", `${((district.origin[0] - minX) / spanX) * 100}%`);
        button.style.setProperty("--my", `${((district.origin[1] - minZ) / spanZ) * 100}%`);
        button.style.setProperty("--mw", `${(district.size / spanX) * 100}%`);
        button.style.setProperty("--mh", `${(district.size / spanZ) * 100}%`);
        return { button, badges };
    });

    board.append(...nodes.map(({ button }) => button));

    for (const { zone, tile: [x, z], name } of regionLandmarks) pinAt("map-landmark-pin", zone, x!, z!, name);
    for (const [zone] of districts.entries()) {
        const venue = districtArena(zone);
        if (venue) pinAt(`map-landmark-pin map-arena-pin${venue.rule === "legendary" ? " is-legendary" : ""}`,
            zone, ...venue.tile, venue.name);
    }
    const gatePins = districtGateTiles.flatMap((gates, zone) => gates
        .filter(({ key }) => key !== "wake" || zone !== Zone.Shellbank) // Mark boarding once, on the mainland.
        .map(({ key, tile }) => {
            const element = pinAt("map-gate-pin", zone, ...tile, gateInfo[key].name);
            element.setAttribute("aria-hidden", "true");
            return { element, key };
        }));
    const playerPins = new Map<number, { element: HTMLElement; zone: number; x: number; z: number }>();
    // Swatches share the pin colors in play.css but not the pin classes, which count players and gates.
    const legend = el("ul", { className: "map-gate-legend" }, ...([
        ["is-you", "You"], ["is-landmark", "Landmark"], ["is-gate", "Locked gate"], ["is-gate is-open", "Passable gate"],
    ] as const).map(([pin, label]) => el("li", {}, el("span", { className: `map-legend-swatch ${pin}` }), label)));
    container.replaceChildren(board, legend, detail);

    function updateStructure() {
        const access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster);
        for (const [index, { button, badges }] of nodes.entries()) {
            const friends = snapshot.players.filter((player) => player.zone === index && player.slot !== snapshot.ownSlot).length;
            const discovered = canTravel(index, snapshot.discovered);
            const current = index === snapshot.zone;
            const label = [
                current ? "You" : "",
                friends ? `${friends}★` : "",
                discovered && !current ? "✦" : "",
                snapshot.waypoints.some((waypoint) => waypoint.zone === index) ? "!" : "",
            ].filter(Boolean).join(" ");
            setText(badges, label);
            const name = districts[index]!.name;
            const accessibleName = label ? `${name} ${label}` : name;
            if (button.getAttribute("aria-label") !== accessibleName) button.setAttribute("aria-label", accessibleName);
            button.dataset.current = String(current);
        }
        for (const { element, key } of gatePins) element.dataset.passable = String(access[key]);
        updateDetail(access);
    }

    function update(next: MapSnapshot) {
        snapshot = next;
        const key = JSON.stringify([snapshot.zone, snapshot.ownSlot, snapshot.discovered, snapshot.market,
            snapshot.players.map(({ slot, zone, appearance }) => [slot, zone, appearance]), snapshot.waypoints,
            snapshot.training.result, snapshot.training.roster.entries.map(({ species }) => species),
            snapshot.story.stage, snapshot.story.form, snapshot.ferry]);
        const structureChanged = key !== structureKey;
        if (structureChanged) {
            structureKey = key;
            updateStructure();
            for (const [slot, pin] of playerPins) {
                if (snapshot.players.some((player) => player.slot === slot && districts[player.zone])) continue;
                pin.element.remove();
                playerPins.delete(slot);
            }
        }
        for (const player of snapshot.players) {
            const d = districts[player.zone];
            if (!d) continue;
            const x = player.x ?? d.arrival[0];
            const z = player.z ?? d.arrival[1];
            let pin = playerPins.get(player.slot);
            if (!pin) {
                const element = el("span", { className: "map-player-pin" });
                board.append(element);
                pin = { element, zone: -1, x, z };
                playerPins.set(player.slot, pin);
            }
            if (structureChanged) {
                const self = player.slot === snapshot.ownSlot;
                pin.element.classList.toggle("is-self", self);
                pin.element.title = self ? "You" : characters[player.appearance]?.name ?? "Friend";
            }
            if (pin.zone !== player.zone || pin.x !== x || pin.z !== z) {
                placePin(pin.element, player.zone, x, z);
                pin.zone = player.zone;
                pin.x = x;
                pin.z = z;
            }
        }
    }

    update(initial);
    return update;
}
