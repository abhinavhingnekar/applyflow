import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { maxPostingUrlLength } from "../types";
import { ImportError } from "./errors";

const localSuffix = /(?:^|\.)(?:localhost|local|internal|localhost\.localdomain|localdomain|lan|home|corp|onion|test|invalid|example|arpa)$/i;
const ipv4Special = ["192.0.0.0/24", "192.88.99.0/24", "192.31.196.0/24", "192.52.193.0/24", "192.175.48.0/24"]
  .map((range) => ipaddr.IPv4.parseCIDR(range));
const ipv6Global = ipaddr.IPv6.parseCIDR("2000::/3");
const ipv6Special = ["2001::/23", "2002::/16", "3fff::/20"]
  .map((range) => ipaddr.IPv6.parseCIDR(range));

export function postingUrl(input: string) {
  let url: URL;
  if (input.length > maxPostingUrlLength) throw new ImportError("invalid");
  try {
    url = new URL(input);
  } catch {
    throw new ImportError("invalid");
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) throw new ImportError("blocked");
  if ([...url.searchParams.keys()].some((key) => /^(?:access_token|auth_token|id_token|signature|x-amz-credential|x-amz-signature|x-goog-signature)$/i.test(key))) {
    throw new ImportError("blocked");
  }
  const hostname = url.hostname.replace(/\.$/, "");
  if (!hostname.includes(".") || isIP(hostname) || localSuffix.test(hostname)
    || !hostname.split(".").every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label))) {
    throw new ImportError("blocked");
  }
  url.hostname = hostname;
  url.hash = "";
  return url;
}

export function isPublicAddress(address: string) {
  if (!isIP(address) || address.includes("%")) return false;
  const parsed = ipaddr.parse(address);
  if (parsed.range() !== "unicast") return false;
  if (parsed instanceof ipaddr.IPv4) {
    return !ipv4Special.some((range) => parsed.match(range));
  }
  return parsed.match(ipv6Global) && !ipv6Special.some((range) => parsed.match(range));
}
