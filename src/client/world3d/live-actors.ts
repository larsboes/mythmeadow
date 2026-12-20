import { eulerToQuat, type MeshHandle, MeshInstance, Transform } from "@dylanebert/shallot";
import { type Villager, villagers, villagerStyle } from "./villagers";
import { paintedLook } from "./avatar-actors";
import type { AvatarLooks } from "./avatar-looks";
import { creatureMesh } from "./creature-meshes";
import { districtSampler } from "./district-meshes";
import { groundHeight } from "./ground-mesh";
import { type LiveMesh, type LivePiece, livePieces, type LiveView } from "./live";
import { type PropName, propShapes } from "./prop-shapes";
import type { SceneKit } from "./scene-kit";

/** How often the live pieces are derived from game state again. Motion between refreshes runs every frame. */
const LIVE_REFRESH_MS = 250;

type Shown = { readonly eid: number; readonly piece: LivePiece; readonly y: number; mesh: MeshHandle };

/**
 * Keep villagers, creatures and interactive props in the scene. A refresh compares the pieces by key:
 * a piece that stays keeps its entity, a new one spawns, a missing one is destroyed.
 */
export function createLiveActors(kit: SceneKit, looks: AvatarLooks) {
    const shown = new Map<string, Shown>();
    const transforms = kit.world.storage(Transform);
    const instances = kit.world.storage(MeshInstance);
    let refreshedAt = -Infinity;
    /** Shown pieces by filter, kept until a refresh changes the set. Pass the same filter function every frame. */
    const groups = new Map<(piece: LivePiece) => boolean, Shown[]>();
    const roles = Object.keys(villagers) as Villager[];
    const warmed = new Set<Villager>();

    function villagerLook(role: Villager) {
        return looks.lookFor(villagers[role].appearance, villagerStyle(role));
    }

    /** Fetch the starting district's costumes before the first frame, even when the player stands still. */
    async function loadVillagers(view: LiveView, zone: number) {
        const loads: Promise<void>[] = [];
        for (const { mesh } of livePieces(view, zone)) {
            if (!mesh.startsWith("villager:")) continue;
            const { loading } = villagerLook(mesh.slice("villager:".length) as Villager);
            if (loading) loads.push(loading);
        }
        await Promise.all(loads);
    }

    /** The mesh for a piece, or undefined while a villager's fitted look still loads or may not load yet. */
    function meshFor(name: LiveMesh, villagerLooks = true): MeshHandle | undefined {
        const [kind, id] = name.split(":") as [string, string];
        if (kind === "prop") {
            const build = propShapes[id as PropName];
            return build && kit.shape(name, build);
        }
        if (kind === "creature") return creatureMesh(kit, id);
        const role = id as Villager;
        if (!villagerLooks) return undefined;
        return villagerLook(role).poses.get("rest");
    }

    function refresh(view: LiveView, zones: Iterable<number>, villagerZone: (zone: number) => boolean) {
        const seen = new Set<string>();
        for (const zone of zones) {
            const villagerLooks = villagerZone(zone);
            for (const piece of livePieces(view, zone)) {
                seen.add(piece.key);
                const mesh = meshFor(piece.mesh, villagerLooks);
                if (mesh === undefined) continue;
                const current = shown.get(piece.key);
                if (current && samePlace(current.piece, piece)) {
                    if (current.mesh !== mesh) instances.mesh.set(current.eid, current.mesh = mesh);
                    continue;
                }
                groups.clear();
                if (current) kit.world.destroy(current.eid);
                const y = groundHeight(districtSampler, piece.x, piece.z);
                const eid = kit.spawn(mesh, kit.material("painted", paintedLook), [piece.x, y, piece.z], [piece.scale, piece.scale, piece.scale]);
                transforms.rotation.set(eid, ...eulerToQuat(0, piece.yaw, 0));
                shown.set(piece.key, { eid, piece, y, mesh });
            }
        }
        for (const [key, { eid }] of shown) {
            if (seen.has(key)) continue;
            groups.clear();
            kit.world.destroy(eid);
            shown.delete(key);
        }
    }

    function move(now: number) {
        for (const { eid, piece, y } of shown.values()) {
            if (piece.motion === "bob") {
                transforms.translation.set(eid, piece.x, y + 0.03 + Math.sin(now / 580 + piece.phase) * 0.03, piece.z);
            } else if (piece.motion === "wander") {
                const t = now / 1700 + piece.phase;
                transforms.translation.set(eid, piece.x + Math.sin(t) * 0.22, y + Math.abs(Math.sin(t * 3.5)) * 0.05, piece.z + Math.sin(t * 2) * 0.14);
            }
        }
    }

    /**
     * Start loading the next villager's look that is not loaded yet, while the look queue is idle. A
     * villager then never loads at the district crossing that brings it into the scene.
     */
    function warmNext() {
        const role = roles.find((candidate) => !warmed.has(candidate));
        if (!role || !looks.idle()) return;
        warmed.add(role);
        meshFor(`villager:${role}`);
    }

    /**
     * Show the live pieces of `zones`. `still` holds every piece in place for reduced motion. Villager
     * looks load only in zones that pass `villagerZone`. With `warm`, each refresh may start loading one
     * more villager's look ahead of need.
     */
    function sync(view: LiveView, zones: Iterable<number>, now: number, still: boolean, warm: boolean,
        villagerZone: (zone: number) => boolean = () => true) {
        if (now - refreshedAt >= LIVE_REFRESH_MS) {
            refreshedAt = now;
            refresh(view, zones, villagerZone);
            if (warm) warmNext();
        }
        if (!still) move(now);
    }

    return {
        sync,
        loadVillagers,
        count: () => shown.size,
        /** The shown pieces that pass `pick`, with their ground heights. Do not change the returned list. */
        where(pick: (piece: LivePiece) => boolean): readonly Shown[] {
            let group = groups.get(pick);
            if (!group) {
                group = [...shown.values()].filter(({ piece }) => pick(piece));
                groups.set(pick, group);
            }
            return group;
        },
    };
}

function samePlace(a: LivePiece, b: LivePiece) {
    return a.x === b.x && a.z === b.z && a.yaw === b.yaw && a.scale === b.scale && a.motion === b.motion && a.label === b.label;
}
