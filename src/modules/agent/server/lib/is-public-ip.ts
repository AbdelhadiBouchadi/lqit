import { BlockList, isIP } from "node:net";

const IPV4_RANGES: readonly [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

const IPV6_RANGES: readonly [string, number][] = [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["2001:db8::", 32],
  ["64:ff9b::", 96],
];

const blockList = new BlockList();
for (const [address, prefix] of IPV4_RANGES) blockList.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of IPV6_RANGES) blockList.addSubnet(address, prefix, "ipv6");

const MAPPED_DOTTED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;
const MAPPED_HEX = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i;

// ::ffff:10.0.0.1 would slip past the ipv6 list, so mapped addresses are checked as the ipv4 they carry
export const unwrapMappedIpv4 = (address: string): string => {
  const dotted = MAPPED_DOTTED.exec(address);
  if (dotted?.[1]) return dotted[1];
  const hex = MAPPED_HEX.exec(address);
  if (hex?.[1] && hex[2]) {
    const high = Number.parseInt(hex[1], 16);
    const low = Number.parseInt(hex[2], 16);
    return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
  }
  return address;
};

// anything that isn't a valid ip counts as non-public
export const isPublicIp = (raw: string): boolean => {
  const address = unwrapMappedIpv4(raw.replace(/^\[|\]$/g, "").replace(/%.*$/, ""));
  const family = isIP(address);
  if (family === 4) return !blockList.check(address, "ipv4");
  if (family === 6) return !blockList.check(address, "ipv6");
  return false;
};
