import { describe, expect, it } from "vitest";

import { isPublicIp, unwrapMappedIpv4 } from "./is-public-ip";

describe("isPublicIp", () => {
  it.each(["41.248.12.7", "105.158.1.1", "8.8.8.8", "2a00:1450:4007:80e::200e"])("lets %s through", (ip) => {
    expect(isPublicIp(ip)).toBe(true);
  });

  it.each([
    ["loopback", "127.0.0.1"],
    ["loopback, high", "127.255.255.254"],
    ["cloud metadata", "169.254.169.254"],
    ["private 10/8", "10.0.0.5"],
    ["private 172.16/12", "172.31.255.1"],
    ["private 192.168/16", "192.168.1.1"],
    ["carrier nat", "100.64.0.1"],
    ["this network", "0.0.0.0"],
    ["benchmarking", "198.18.0.1"],
    ["documentation", "203.0.113.9"],
    ["multicast", "224.0.0.1"],
    ["reserved", "255.255.255.255"],
    ["ipv6 unspecified", "::"],
    ["ipv6 loopback", "::1"],
    ["ipv6 ula", "fd12:3456:789a::1"],
    ["ipv6 link-local", "fe80::1"],
    ["ipv6 multicast", "ff02::1"],
    ["ipv6 documentation", "2001:db8::1"],
    ["nat64", "64:ff9b::a00:1"],
    ["mapped loopback", "::ffff:127.0.0.1"],
    ["mapped metadata, hex form", "::ffff:a9fe:a9fe"],
    ["bracketed ipv6", "[::1]"],
    ["zone id", "fe80::1%eth0"],
  ])("blocks %s (%s)", (_label, ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });

  it("treats a non-ip as non-public", () => {
    expect(isPublicIp("atlas-emballage.ma")).toBe(false);
    expect(isPublicIp("")).toBe(false);
  });

  it("lets a mapped public address through", () => {
    expect(isPublicIp("::ffff:41.248.12.7")).toBe(true);
  });
});

describe("unwrapMappedIpv4", () => {
  it("unwraps both notations", () => {
    expect(unwrapMappedIpv4("::ffff:10.0.0.1")).toBe("10.0.0.1");
    expect(unwrapMappedIpv4("::ffff:a00:1")).toBe("10.0.0.1");
    expect(unwrapMappedIpv4("2a00::1")).toBe("2a00::1");
  });
});
