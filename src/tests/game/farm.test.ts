import { expect, test } from "bun:test";
import { createConnection, createServer, type Socket } from "node:net";
import { createApp, type App } from "@dylanebert/shallot/app";
import { Time } from "@dylanebert/shallot/ecs";
import { client } from "@dylanebert/shallot/multiplayer";
import { serveRooms } from "@dylanebert/shallot/multiplayer/bun";
import { farm, FarmSession } from "../../game/farm";
import { Avatar, MoveClock } from "../../game/schema";
import { defaultWardrobe, wardrobe } from "../../domain/characters";
import { FARM_GATE, Zone } from "../../domain/map";

test("invited players share positions and can harvest once from beside the crop", async () => {
    const server = serveRooms(farm, { hostname: "127.0.0.1", port: 0 });
    const serverPort = server.port!;
    const apps: App[] = [];
    const sockets = new Set<Socket>();
    let firstRoute: Socket | undefined;
    let routes = 0;
    const relay = createServer((downstream) => {
        routes++;
        firstRoute ??= downstream;
        const upstream = createConnection(serverPort, "127.0.0.1");
        for (const socket of [downstream, upstream]) {
            sockets.add(socket);
            socket.on("error", () => {});
            socket.on("close", () => {
                sockets.delete(socket);
                const other = socket === downstream ? upstream : downstream;
                other.destroy();
            });
        }
        downstream.pipe(upstream);
        upstream.pipe(downstream);
    });
    const base = `127.0.0.1:${serverPort}`;
    try {
        const relayPort = await new Promise<number>((resolve, reject) => {
            relay.once("error", reject);
            relay.listen(0, "127.0.0.1", () => {
                resolve((relay.address() as { port: number }).port);
            });
        });
        const reservation = await fetch(`http://${base}/rooms`, { method: "POST" });
        expect(reservation.status).toBe(201);
        const { code, creator } = await reservation.json();
        const join = async (claim?: string, port = serverPort) => {
            const joinQuery = new URLSearchParams({ intent: "join", code });
            if (claim) joinQuery.set("creator", claim);
            const app = await createApp({
                defaults: false,
                plugins: [client(farm, { url: `ws://127.0.0.1:${port}/game?${joinQuery}` })],
            });
            apps.push(app);
            return () => app.world.resource(FarmSession).client;
        };
        const until = async (predicate: () => boolean) => {
            const deadline = performance.now() + 2000;
            do {
                await Bun.sleep(8);
                for (const app of apps) {
                    app.world.step(Time.FIXED_DT / 2);
                    app.world.resource(FarmSession).client?.update();
                }
                if (predicate()) return;
            } while (performance.now() < deadline);
            throw new Error("Timed out waiting for replicated farm state");
        };
        const first = await join(creator, relayPort);
        await until(() => first()?.snapshot()?.harvested === false);
        const second = await join();
        await until(() => first()?.snapshot()?.players.length === 2 &&
            second()?.snapshot()?.players.length === 2);

        const nordic = { ...defaultWardrobe, top: wardrobe.top.indexOf("Rose tweed"),
            hairStyle: wardrobe.hairStyle.indexOf("Long sleek"), hair: 6 };
        first()!.chooseAppearance(3, nordic);
        second()!.chooseAppearance(0);
        await until(() => first()?.snapshot()?.selected === true &&
            second()?.snapshot()?.selected === true);
        const firstPlayer = first()!.snapshot()!;
        const secondPlayer = second()!.snapshot()!;
        expect(firstPlayer.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: firstPlayer.ownSlot, appearance: 3 }),
            expect.objectContaining({ slot: secondPlayer.ownSlot, appearance: 0 }),
        ]));
        expect(secondPlayer.players.find(player => player.slot === firstPlayer.ownSlot))
            .toMatchObject({ appearance: 3, ...nordic });
        expect(firstPlayer.ownSlot).not.toBe(secondPlayer.ownSlot);
        expect(firstPlayer.players).toEqual(expect.arrayContaining(secondPlayer.players));
        expect(firstPlayer.canReachCrop).toBe(false);
        for (const [app, own] of [[apps[0]!, firstPlayer], [apps[1]!, secondPlayer]] as const) {
            expect(Array.from(app.world.query([Avatar, MoveClock]), (seat) => app.world.get(seat, Avatar)!.slot))
                .toEqual([own.ownSlot]);
        }

        const stillAtSpawn = firstPlayer.players.find((player) => player.slot === firstPlayer.ownSlot);
        first()!.harvest();
        first()!.move(0, -2);
        second()!.move(1, 0);
        await until(() => first()?.snapshot()?.players.some(({ slot, x, z }) =>
            slot === secondPlayer.ownSlot && x === 5 && z === 4) === true);
        expect(first()!.snapshot()!.harvested).toBe(false);
        expect(first()!.snapshot()!.players.find((player) => player.slot === firstPlayer.ownSlot))
            .toEqual(stillAtSpawn);

        const advance = async (
            player: typeof first, dx: number, dz: number, expectedX: number, expectedZ: number,
        ) => {
            const slot = player()!.snapshot()!.ownSlot;
            player()!.move(dx, dz);
            await until(() => [first, second].every((peer) =>
                peer()?.snapshot()?.players.some(({ slot: playerSlot, x, z }) =>
                    playerSlot === slot && x === expectedX && z === expectedZ)));
            // Wait for the authoritative move cooldown while both clients process replication.
            const ready = performance.now() + 200;
            await until(() => performance.now() >= ready);
        };
        await advance(first, 1, 0, 4, 4);
        await advance(first, 1, 0, 5, 4);
        await advance(first, 1, 0, 6, 4);
        await advance(second, 1, 0, 6, 4);
        await advance(second, 1, 0, 7, 4);
        await advance(second, 0, 1, 7, 5);

        // Both players are adjacent. The crop tile and creek tile are both blocked.
        expect(first()!.snapshot()!.canReachCrop).toBe(true);
        expect(second()!.snapshot()!.canReachCrop).toBe(true);
        first()!.move(0, 1);
        second()!.move(1, 0);
        first()!.harvest();
        second()!.harvest();
        await until(() => !!first()?.snapshot()?.harvested && !!second()?.snapshot()?.harvested);
        expect(first()!.snapshot()!.players).toEqual(expect.arrayContaining([
            expect.objectContaining({ slot: firstPlayer.ownSlot, x: 6, z: 4 }),
            expect.objectContaining({ slot: secondPlayer.ownSlot, x: 7, z: 5 }),
        ]));
        expect([first()!.snapshot()!.crops, second()!.snapshot()!.crops].sort()).toEqual([0, 1]);

        const beforeReconnect = first()!.snapshot()!;
        firstRoute!.resetAndDestroy();
        await until(() => routes === 2);
        expect(first()!.snapshot()).toMatchObject({
            ownSlot: beforeReconnect.ownSlot,
            selected: true,
            crops: beforeReconnect.crops,
            harvested: true,
        });
        // A command can wait for the fresh replication image after the socket opens.
        let sentAt = -Infinity;
        await until(() => {
            if (performance.now() - sentAt > 200) {
                first()!.move(-1, 0);
                sentAt = performance.now();
            }
            return second()?.snapshot()?.players.some(({ slot, x, z }) =>
                slot === firstPlayer.ownSlot && x === 5 && z === 4) === true;
        });

        const newcomer = await join();
        await until(() => newcomer()?.snapshot()?.harvested === true);
        expect(newcomer()!.snapshot()).toMatchObject({ harvested: true, crops: 0 });
        expect(newcomer()!.snapshot()!.players).toHaveLength(3);
        newcomer()!.chooseAppearance(2);
        await until(() => newcomer()?.snapshot()?.selected === true);
        const visitorSlot = newcomer()!.snapshot()!.ownSlot;
        const moveVisitor = async (dx: number, dz: number, x: number, z: number, zone: number) => {
            newcomer()!.move(dx, dz);
            await until(() => first()?.snapshot()?.players.some((player) =>
                player.slot === visitorSlot && player.x === x && player.z === z && player.zone === zone) === true);
            const ready = performance.now() + 200;
            await until(() => performance.now() >= ready);
        };
        for (let z = 6; z <= FARM_GATE[1]; z++) await moveVisitor(0, 1, 3, z, Zone.Farm);
        await moveVisitor(0, 1, 6, 0, Zone.Willowbank);
        for (let z = 1; z <= 4; z++) await moveVisitor(0, 1, 6, z, Zone.Willowbank);
        await moveVisitor(-1, 0, 5, 4, Zone.Willowbank); // Beside the flood marker at the court entrance.
        expect(newcomer()!.snapshot()).toMatchObject({ zone: Zone.Willowbank, canReachCrop: false });
        newcomer()!.explore();
        await until(() => first()?.snapshot()?.discovered === 1 &&
            newcomer()?.snapshot()?.discovered === 1);
    } finally {
        for (const app of apps) app.dispose();
        for (const socket of sockets) socket.destroy();
        relay.close();
        server.stop();
    }
}, 12000);
