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
import { btn, el, setPressed } from "../ui/dom";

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

let selectedZone: number | undefined;

export function renderValleyMap(
    container: HTMLElement,
    snapshot: MapSnapshot,
    actions: {
        onTravel: (zone: number) => void;
        onWalkTo: (pos: ValleyPosition) => void;
        onPing: (zone: number) => void;
        onClose: () => void;
    },
) {
    const marketOpen = snapshot.market === Market.Open;
    const busy = snapshot.training.result === Result.Active;
    const access = valleyAccess(snapshot.story, snapshot.market, snapshot.ferry, snapshot.training.roster);
    if (selectedZone === undefined || !districts[selectedZone]) selectedZone = snapshot.zone;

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

    const detail = el("div", { className: "valley-map-detail" });
    const paintDetail = (zone: number) => {
        const district = districts[zone]!;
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
        const go = btn(discovered ? "Fast travel" : offshore ? "Sail there" : "Walk there", () => {
            if (discovered) actions.onTravel(zone);
            else actions.onWalkTo({ zone, x: district.arrival[0], z: district.arrival[1] });
            actions.onClose();
        }, { disabled: zone === snapshot.zone || busy || (offshore && !access.wake) });
        const venue = districtArena(zone);
        const ring = venue ? btn(`Walk to ${venue.name}`, () => {
            actions.onWalkTo({ zone, x: venue.tile[0], z: venue.tile[1] });
            actions.onClose();
        }, { disabled: busy || (venue.rule === "legendary" && !access[venue.gate]) }) : undefined;
        const jetty = zone === Zone.Coast ? btn("Walk to jetty", () => {
            const [x, z] = SALTMARROW_JETTY;
            actions.onWalkTo({ zone, x, z });
            actions.onClose();
        }, { disabled: busy }) : undefined;
        const ping = btn("Ping", () => actions.onPing(zone), { disabled: busy });
        ping.setAttribute("aria-label", `Ping ${district.name}`);
        const status = [
            zone === snapshot.zone ? "Current location" : offshore ? "Offshore from Saltmarrow’s jetty" : discovered ? "Fast travel unlocked" : "Unexplored landmark",
            visitors.length ? `Here: ${visitors.join(", ")}` : "",
            pings.length ? `Ping: ${pings.join(", ")}` : "",
            zone === Zone.Mistwood && marketOpen ? "Ridge trail open" : "",
        ].filter(Boolean).join(" · ");
        const head = el("div", { className: "valley-map-detail-head" },
            el("strong", { text: district.name }), el("span", { text: status }));
        const gates = new Set(districtGateTiles[zone]?.map(({ key }) => key));
        if (gates.size) {
            const list = el("ul", { className: "map-gate-list" }, ...Array.from(gates, (key) => {
                const { name, ability } = gateInfo[key];
                return el("li", { text: `${name} · ${access[key] ? "Passable" : "Locked"} · Requires ${ability}` });
            }));
            list.setAttribute("aria-label", "Ability gates");
            head.append(list);
        }
        detail.replaceChildren(head, el("div", { className: "valley-map-detail-actions" }, go, ping, ...(ring ? [ring] : []), ...(jetty ? [jetty] : [])));
    };

    const nodes = districts.map((district, zone) => {
        const visitors = snapshot.players.filter((p) => p.zone === zone);
        const hasPing = snapshot.waypoints.some((w) => w.zone === zone);
        const discovered = canTravel(zone, snapshot.discovered);
        const badges = [
            zone === snapshot.zone ? "You" : "",
            visitors.some((v) => v.slot !== snapshot.ownSlot) ? `${visitors.filter((v) => v.slot !== snapshot.ownSlot).length}★` : "",
            discovered && zone !== snapshot.zone ? "✦" : "",
            hasPing ? "!" : "",
        ].filter(Boolean).join(" ");
        const node = btn([
            el("span", { className: "map-node-name", text: district.name }),
            el("span", { className: "map-node-compact", text: compactNames[zone] ?? district.name }),
            el("span", { className: "map-node-meta", text: badges }),
        ], () => {
            selectedZone = zone;
            nodes.forEach((b, i) => setPressed(b, i === zone));
            paintDetail(zone);
        }, {
            className: "map-region-node", title: district.name,
            pressed: zone === selectedZone,
        });
        node.setAttribute("aria-label", badges ? `${district.name} ${badges}` : district.name);
        node.style.setProperty("--mx", `${((district.origin[0] - minX) / spanX) * 100}%`);
        node.style.setProperty("--my", `${((district.origin[1] - minZ) / spanZ) * 100}%`);
        node.style.setProperty("--mw", `${(district.size / spanX) * 100}%`);
        node.style.setProperty("--mh", `${(district.size / spanZ) * 100}%`);
        if (zone === snapshot.zone) node.dataset.current = "true";
        if (discovered) node.dataset.discovered = "true";
        return node;
    });

    board.append(...nodes);

    for (const { zone, tile: [x, z], name } of regionLandmarks) pinAt("map-landmark-pin", zone, x!, z!, name);
    for (const [zone] of districts.entries()) {
        const venue = districtArena(zone);
        if (venue) pinAt(`map-landmark-pin map-arena-pin${venue.rule === "legendary" ? " is-legendary" : ""}`,
            zone, ...venue.tile, venue.name);
    }
    districtGateTiles.forEach((gates, zone) => {
        for (const { key, tile } of gates) {
            if (key === "wake" && zone === Zone.Shellbank) continue; // Mark boarding once, on the mainland.
            const pin = pinAt("map-gate-pin", zone, ...tile, gateInfo[key].name);
            pin.dataset.passable = String(access[key]);
            pin.setAttribute("aria-hidden", "true");
        }
    });
    const playerPins = new Map<number, { element: HTMLElement; x: number; z: number }>();
    for (const player of snapshot.players) {
        const d = districts[player.zone];
        if (!d) continue;
        const self = player.slot === snapshot.ownSlot;
        const x = player.x ?? d.arrival[0];
        const z = player.z ?? d.arrival[1];
        const element = pinAt(self ? "map-player-pin is-self" : "map-player-pin", player.zone,
            x, z, self ? "You" : characters[player.appearance]?.name ?? "Friend");
        playerPins.set(player.slot, { element, x, z });
    }

    paintDetail(selectedZone);
    const legend = el("p", { className: "map-gate-legend", text: "◇ Locked gate · ◆ Passable gate" });
    container.replaceChildren(board, legend, detail);

    return (players: MapSnapshot["players"]) => {
        for (const player of players) {
            const pin = playerPins.get(player.slot);
            const d = districts[player.zone];
            if (!pin || !d) continue;
            const x = player.x ?? d.arrival[0];
            const z = player.z ?? d.arrival[1];
            if (pin.x === x && pin.z === z) continue;
            placePin(pin.element, player.zone, x, z);
            pin.x = x;
            pin.z = z;
        }
    };
}
