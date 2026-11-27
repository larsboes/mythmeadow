import { characters } from "../../domain/characters";
import { districtArena } from "../../domain/district-arenas";
import { Zone } from "../../domain/map";
import { Result } from "../../domain/progression";
import { Market } from "../../domain/valley-events";
import { canTravel, districts, type ValleyPosition } from "../../domain/valley-map";
import { btn, el } from "../ui/dom";

type MapSnapshot = {
    zone: number;
    ownSlot: number;
    discovered: number;
    market: number;
    players: { slot: number; zone: number; appearance: number }[];
    waypoints: { slot: number; zone: number }[];
    training: { result: number };
};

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
    container.replaceChildren(...districts.map((district, zone) => {
        const visitors = snapshot.players
            .filter((player) => player.zone === zone)
            .map((player) => player.slot === snapshot.ownSlot ? "You" : characters[player.appearance]?.name ?? "Friend");
        const pings = snapshot.waypoints
            .filter((waypoint) => waypoint.zone === zone)
            .map((waypoint) => {
                const player = snapshot.players.find(({ slot }) => slot === waypoint.slot);
                return waypoint.slot === snapshot.ownSlot ? "you" : characters[player?.appearance ?? -1]?.name ?? "friend";
            });
        const discovered = canTravel(zone, snapshot.discovered);
        const go = btn(discovered ? "Fast travel" : "Walk there", () => {
            if (discovered) actions.onTravel(zone);
            else actions.onWalkTo({ zone, x: district.arrival[0], z: district.arrival[1] });
            actions.onClose();
        }, { disabled: zone === snapshot.zone || busy });

        const venue = districtArena(zone);
        const ring = venue ? btn(`Walk to ${venue.name}`, () => {
            actions.onWalkTo({ zone, x: venue.tile[0], z: venue.tile[1] });
            actions.onClose();
        }, { disabled: busy }) : undefined;
        const ping = btn("Ping", () => actions.onPing(zone), { disabled: busy });
        ping.setAttribute("aria-label", `Ping ${district.name}`);

        const info = [
            visitors.join(", "),
            pings.length ? `Ping from ${pings.join(", ")}` : "",
            zone === Zone.Mistwood && marketOpen ? "Ridge trail to Home Farm" : "",
        ].filter(Boolean).join(" · ");

        return el("li", undefined,
            el("strong", { text: district.name }),
            el("span", { text: info }),
            go,
            ping,
            ...(ring ? [ring] : []),
        );
    }));
}
