import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";

function localAddresses() {
    return [...new Set(Object.values(networkInterfaces()).flatMap((entries) =>
        (entries ?? []).filter(({ family, internal }) => family === "IPv4" && !internal).map(({ address }) => address)))];
}

function isPrivate(address: string) {
    const [first, second = -1] = address.split(".").map(Number);
    return first === 10 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31);
}

async function defaultRouteAddress() {
    const socket = createSocket("udp4");
    try {
        // Connecting to a numeric documentation address consults the routing table without sending a packet.
        await new Promise<void>((resolve, reject) => {
            socket.once("error", reject);
            socket.connect(9, "192.0.2.1", resolve);
        });
        return socket.address().address;
    } catch {
        return undefined;
    } finally {
        socket.close();
    }
}

/** Choose an assigned IPv4 address for LAN invites, preferring the default route over extra adapters. */
export async function resolveLanAddress(
    requested?: string,
    available: readonly string[] = localAddresses(),
    routedAddress = defaultRouteAddress,
) {
    if (!available.length) throw new Error("No LAN address found. Connect to Wi-Fi or Ethernet and try again.");
    if (requested !== undefined) {
        if (available.includes(requested)) return requested;
        throw new Error(`LAN address ${requested} is not assigned to this machine. Available: ${available.join(", ")}.`);
    }
    const candidates = available.filter(isPrivate);
    if (candidates.length === 1) return candidates[0]!;
    const routed = candidates.length > 1 ? await routedAddress() : undefined;
    if (routed && candidates.includes(routed)) return routed;
    throw new Error(`Could not choose a LAN address. Run bun run lan --lan-address <address>. Available: ${available.join(", ")}.`);
}
