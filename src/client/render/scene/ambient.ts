import { regions, Zone } from "../../../domain/map";
import { distance } from "../../../domain/story";
import { worldTile } from "../../../domain/valley-map";
import { rillkinBank } from "./farm-details";
import { LIGHT_TRANSITION_MS, type SceneState } from "./projection";

/** A visible waterfall within a screen of the player keeps the scene animating. */
function nearFall(state: SceneState) {
    if (state.retroMode || state.reducedEffects || state.ownSlot === undefined) return false;
    const player = state.avatars.get(state.ownSlot);
    if (!player) return false;
    return regions[state.zone]!.falls.some(({ tile, toward: [dx, dz] }) =>
        (dx > 0 || dz > 0) && distance(player.x, player.z, worldTile(state.zone, ...tile)) <= 10);
}

/** Rillkin on the farm bank animates while the player stands within three tiles. */
function watchingRillkin(state: SceneState) {
    if (state.retroMode || state.zone !== Zone.Farm || state.ownSlot === undefined) return false;
    const bank = rillkinBank(state.story);
    const player = state.avatars.get(state.ownSlot);
    return bank !== undefined && player !== undefined &&
        distance(player.x, player.z, worldTile(Zone.Farm, ...bank)) <= 3;
}

/** True when the idle scene still needs repaints: weather, fireflies, a light change, water, or Rillkin. */
export function hasAmbientAnimation(state: SceneState, reducedMotion: boolean, fireflies: boolean) {
    return !reducedMotion && (state.weatherMode !== "clear" || fireflies && !state.retroMode ||
        state.paintedAt < state.timeChangedAt + LIGHT_TRANSITION_MS || watchingRillkin(state) || nearFall(state));
}
