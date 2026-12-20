import { createSession } from "@dylanebert/shallot/multiplayer/testing";
import { farm, FarmSession } from "../../game/farm";

/** Two replicated clients for gameplay tests. Use the room host instead for admission, saves and reconnects. */
export async function steppedFarm(seed: number) {
    const session = await createSession(farm, { clients: 2, seed });
    const worlds = session.clients.map(peer => peer.world);
    const advance = async (ticks = 16) => {
        for (let i = 0; i < ticks; i++) {
            await session.advance();
            // The game flushes intents and acknowledges replication outside Shallot's fixed step.
            for (const world of worlds) world.resource(FarmSession).client?.update();
        }
    };
    try {
        await advance();
        const players = worlds.map(world => world.resource(FarmSession).client!);
        return { server: session.server.world, worlds, players, advance, dispose: () => session.dispose() };
    } catch (error) {
        await session.dispose();
        throw error;
    }
}
