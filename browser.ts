import { createApp, type App } from "@dylanebert/shallot/app";
import { client } from "@dylanebert/shallot/multiplayer";
import { farm, FarmSession } from "./farm";
import type { Tile } from "./map";
import { mountFarmScene } from "./scene";

const status = document.querySelector<HTMLParagraphElement>("#status")!;
const create = document.querySelector<HTMLButtonElement>("#create")!;
const field = document.querySelector<HTMLElement>("#field")!;
const copy = document.querySelector<HTMLButtonElement>("#copy")!;
const plot = document.querySelector<HTMLParagraphElement>("#plot")!;
const inventory = document.querySelector<HTMLOutputElement>("#inventory")!;
const harvest = document.querySelector<HTMLButtonElement>("#harvest")!;
const canvas = document.querySelector<HTMLCanvasElement>("#farm-scene")!;
const setScene = mountFarmScene(canvas, () => harvest.click());

let movePlayer: ((dx: number, dz: number) => void) | undefined;
let lastMove = -Infinity;
const movement: Record<string, Tile> = {
    w: [0, -1], arrowup: [0, -1],
    a: [-1, 0], arrowleft: [-1, 0],
    s: [0, 1], arrowdown: [0, 1],
    d: [1, 0], arrowright: [1, 0],
};
window.addEventListener("keydown", (event) => {
    if (!movePlayer || event.metaKey || event.ctrlKey || event.altKey) return;
    const direction = movement[event.key.toLowerCase()];
    if (!direction) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastMove < 155) return;
    lastMove = now;
    movePlayer(...direction);
});

async function join(code: string, creator?: string) {
    create.disabled = true;
    status.textContent = "Joining the farm…";
    const endpoint = new URL("/game", location.origin);
    endpoint.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    endpoint.searchParams.set("intent", "join");
    endpoint.searchParams.set("code", code);
    if (creator) endpoint.searchParams.set("creator", creator);
    let app: App | undefined;
    let stopped = false;
    const timeout = window.setTimeout(() => {
        stop("The farm took too long to join. Please try again.");
    }, 8000);

    function stop(message: string) {
        if (stopped) return;
        stopped = true;
        clearTimeout(timeout);
        movePlayer = undefined;
        app?.dispose();
        field.hidden = true;
        setScene("preview");
        showError(message);
    }

    const joined = await createApp({
        defaults: false,
        plugins: [
            client(farm, {
                url: endpoint.href,
                onError() {
                    stop("The farm closed or refused the connection. You can create a new farm.");
                },
            }),
        ],
    }).catch((error: unknown) => {
        console.error(error);
        stop("Could not connect to the farm. Please try again.");
    });
    if (!joined) return;
    if (stopped) {
        joined.dispose();
        return;
    }
    app = joined;
    const url = new URL(location.href);
    url.search = new URLSearchParams({ room: code }).toString();
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(url.href);
            copy.textContent = "Copied";
        } catch {
            window.prompt("Copy this invite link", url.href);
        }
    };
    let previous: number | undefined;
    let roomShown = false;
    const update = (now: number) => {
        if (stopped) return;
        let snapshot;
        try {
            // The first frame's timestamp can precede the code that registered it.
            joined.world.step(previous === undefined ? 0 : (now - previous) / 1000);
            previous = now;
            const session = joined.world.resource(FarmSession).client;
            session?.update();
            snapshot = session?.snapshot();
        } catch (error) {
            console.error(error);
            stop("The farm stopped updating. Please try again.");
            return;
        }
        if (snapshot) {
            if (!roomShown) {
                roomShown = true;
                clearTimeout(timeout);
                create.hidden = true;
                field.hidden = false;
                status.textContent = "Walk with WASD or the arrow keys.";
                lastMove = -Infinity;
                movePlayer = (dx, dz) => joined.world.resource(FarmSession).client?.move(dx, dz);
                copy.textContent = "Copy invite";
            }
            const nextPlot = snapshot.harvested ? "The plot has been harvested." :
                snapshot.canReachCrop ? "The golden crop is ready." : "Walk beside the golden crop to harvest it.";
            if (plot.textContent !== nextPlot) plot.textContent = nextPlot;
            const nextInventory = String(snapshot.crops);
            if (inventory.value !== nextInventory) inventory.value = nextInventory;
            harvest.disabled = snapshot.harvested || !snapshot.canReachCrop;
            setScene(snapshot.harvested ? "harvested" : "ready",
                snapshot.players, snapshot.ownSlot, snapshot.canReachCrop);
        }
        requestAnimationFrame(update);
    };
    harvest.onclick = () => joined.world.resource(FarmSession).client?.harvest();
    requestAnimationFrame(update);
}

function showError(message: string) {
    status.textContent = message;
    create.hidden = false;
    create.disabled = false;
}

create.onclick = async () => {
    create.disabled = true;
    try {
        const response = await fetch("/rooms", { method: "POST" });
        if (!response.ok) throw new Error("Could not reserve a room.");
        const { code, creator } = await response.json();
        await join(code, creator);
    } catch {
        showError("Could not create a farm. Please try again.");
    }
};

const code = new URL(location.href).searchParams.get("room");
if (code) {
    void join(code).catch(() => showError("Could not join that room. You can create a new farm."));
}
