import { expect, test } from "bun:test";
import { resolveLanAddress } from "../../server/lan-address";

const wifi = "192.168.1.5";
const bridge = "172.17.0.1";
const vpn = "100.64.0.2";
const routedVia = (address?: string) => async () => address;

test("LAN invites use the default-route LAN interface when extra adapters are present", async () => {
    expect(await resolveLanAddress(undefined, [bridge, vpn, wifi], routedVia(wifi))).toBe(wifi);
});

test("one private interface works without a default LAN route", async () => {
    expect(await resolveLanAddress(undefined, [vpn, wifi], routedVia())).toBe(wifi);
});

test("an explicit LAN address must be assigned to this machine", async () => {
    expect(await resolveLanAddress(bridge, [bridge, wifi], routedVia(wifi))).toBe(bridge);
    await expect(resolveLanAddress("192.168.1.6", [bridge, wifi], routedVia(wifi))).rejects.toThrow("not assigned");
});

test("LAN startup gives actionable errors instead of advertising an unreachable adapter", async () => {
    await expect(resolveLanAddress(undefined, [], routedVia())).rejects.toThrow("Connect to Wi-Fi or Ethernet");
    await expect(resolveLanAddress(undefined, [bridge, vpn, wifi], routedVia(vpn))).rejects.toThrow("--lan-address");
    await expect(resolveLanAddress(undefined, [vpn], routedVia(vpn))).rejects.toThrow("--lan-address");
});
