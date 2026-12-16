import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";

/** One external IPv4 address as `os.networkInterfaces()` reports it. */
export type LanInterface = { readonly name: string; readonly address: string; readonly netmask: string };

function localInterfaces(): LanInterface[] {
    return Object.entries(networkInterfaces()).flatMap(([name, entries]) => (entries ?? [])
        .filter(({ family, internal }) => family === "IPv4" && !internal)
        .map(({ address, netmask }) => ({ name, address, netmask })));
}

function isPrivate(address: string) {
    const [first, second = -1] = address.split(".").map(Number);
    return first === 10 || (first === 192 && second === 168) || (first === 172 && second >= 16 && second <= 31);
}

/** Interface families that only carry VPN or dial-up tunnels on macOS and Linux. */
const tunnelName = /^(?:utun|tun|wg|ppp|ipsec)\d*$/u;

/**
 * A tunnel holds a host-only /32 address (WireGuard, Tailscale, most macOS VPNs) or uses a tunnel interface name.
 * Its private address reaches the VPN peer, not devices on the local network, so it never counts as a LAN candidate.
 */
function isTunnel({ name, netmask }: LanInterface) {
    return netmask === "255.255.255.255" || tunnelName.test(name);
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

/**
 * Choose an assigned IPv4 address for LAN invites. Tunnels never qualify automatically; among several private
 * non-tunnel interfaces the default route decides. An explicit `requested` address may name any assigned interface.
 */
export async function resolveLanAddress(
    requested?: string,
    available: readonly LanInterface[] = localInterfaces(),
    routedAddress = defaultRouteAddress,
) {
    if (!available.length) throw new Error("No LAN address found. Connect to Wi-Fi or Ethernet and try again.");
    const addresses = available.map(({ address }) => address);
    if (requested !== undefined) {
        if (addresses.includes(requested)) return requested;
        throw new Error(`LAN address ${requested} is not assigned to this machine. Available: ${addresses.join(", ")}.`);
    }
    const candidates = available.filter((entry) => isPrivate(entry.address) && !isTunnel(entry)).map(({ address }) => address);
    if (candidates.length === 1) return candidates[0]!;
    const routed = candidates.length > 1 ? await routedAddress() : undefined;
    if (routed && candidates.includes(routed)) return routed;
    throw new Error(`Could not choose a LAN address. Run bun run lan --lan-address <address>. Available: ${addresses.join(", ")}.`);
}
