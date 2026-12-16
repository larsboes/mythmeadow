import { expect, test } from "bun:test";
import { type LanInterface, resolveLanAddress } from "../../server/lan-address";

const subnet = "255.255.255.0";
const wifi: LanInterface = { name: "en0", address: "192.168.1.5", netmask: subnet };
const ethernet: LanInterface = { name: "en7", address: "192.168.2.9", netmask: subnet };
const bridge: LanInterface = { name: "docker0", address: "172.17.0.1", netmask: "255.255.0.0" };
const vpn: LanInterface = { name: "utun4", address: "100.64.0.2", netmask: "255.255.255.255" };
/** A WireGuard-style tunnel with a private host address, as macOS reports a VPN that owns the default route. */
const privateVpn: LanInterface = { name: "utun13", address: "10.2.0.2", netmask: "255.255.255.255" };
/** An OpenVPN subnet tunnel: a private /24, recognised only by its interface family. */
const subnetVpn: LanInterface = { name: "tun0", address: "10.8.0.6", netmask: subnet };
const routedVia = (address?: string) => async () => address;

test("LAN invites use the default-route LAN interface when extra adapters are present", async () => {
    expect(await resolveLanAddress(undefined, [bridge, vpn, wifi], routedVia(wifi.address))).toBe(wifi.address);
});

test("one private interface works without a default LAN route", async () => {
    expect(await resolveLanAddress(undefined, [vpn, wifi], routedVia())).toBe(wifi.address);
});

test("a private VPN tunnel that owns the default route is never advertised", async () => {
    expect(await resolveLanAddress(undefined, [wifi, privateVpn], routedVia(privateVpn.address))).toBe(wifi.address);
    expect(await resolveLanAddress(undefined, [subnetVpn, wifi], routedVia(subnetVpn.address))).toBe(wifi.address);
    await expect(resolveLanAddress(undefined, [wifi, ethernet, privateVpn], routedVia(privateVpn.address))).rejects.toThrow("--lan-address");
    await expect(resolveLanAddress(undefined, [privateVpn], routedVia(privateVpn.address))).rejects.toThrow("--lan-address");
});

test("an explicit LAN address must be assigned to this machine", async () => {
    expect(await resolveLanAddress(bridge.address, [bridge, wifi], routedVia(wifi.address))).toBe(bridge.address);
    expect(await resolveLanAddress(privateVpn.address, [privateVpn, wifi], routedVia(wifi.address))).toBe(privateVpn.address);
    await expect(resolveLanAddress("192.168.1.6", [bridge, wifi], routedVia(wifi.address))).rejects.toThrow("not assigned");
});

test("LAN startup gives actionable errors instead of advertising an unreachable adapter", async () => {
    await expect(resolveLanAddress(undefined, [], routedVia())).rejects.toThrow("Connect to Wi-Fi or Ethernet");
    await expect(resolveLanAddress(undefined, [bridge, vpn, wifi], routedVia(vpn.address))).rejects.toThrow("--lan-address");
    await expect(resolveLanAddress(undefined, [vpn], routedVia(vpn.address))).rejects.toThrow("--lan-address");
});
