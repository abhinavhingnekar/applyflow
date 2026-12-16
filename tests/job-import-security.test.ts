import assert from "node:assert/strict";
import test from "node:test";
import { ImportError } from "../src/features/job-import/server/errors";
import { isPublicAddress, postingUrl } from "../src/features/job-import/server/network-policy";
import { createPublicFetcher, type WireResponse } from "../src/features/job-import/server/public-fetch";
import { createImportLimiter } from "../src/features/job-import/server/rate-limit";
import { createImportHandler } from "../src/features/job-import/server/route-handler";

const page = "https://jobs.fictional-careers.com/opening";
const publicAddress = "93.184.216.34";
const limits = { bytes: 48, robotsBytes: 1024, redirects: 2, timeoutMs: 500 };

function response(status: number, headers: WireResponse["headers"] = {}, ...chunks: string[]): WireResponse {
  return {
    status,
    headers,
    body: (async function* () { for (const chunk of chunks) yield Buffer.from(chunk); })(),
    close: () => {},
  };
}

function mockNetwork(routes: Record<string, WireResponse>, answers: (host: string) => string[] = () => [publicAddress]) {
  const connections: [string, string][] = [];
  const fetchPublic = createPublicFetcher({
    resolve: async (host) => answers(host),
    request: async (url, address) => {
      connections.push([url.href, address]);
      const fixture = routes[url.pathname];
      assert.ok(fixture, `Unexpected connection to ${url.href}`);
      return fixture;
    },
  }, limits)();
  return { connections, fetchPublic };
}

test("only accepts unsigned public HTTPS URLs on the standard port", () => {
  for (const url of [
    "http://jobs.fictional-careers.com", "file:///etc/hosts", "https://localhost", "https://jobs.internal",
    "https://[::1]/", "https://127.0.0.1/", "https://2130706433/", "https://jobs.fictional-careers.com:8443/",
    "https://user:pass@jobs.fictional-careers.com/", "https://jobs.fictional-careers.com/?access_token=fixture",
  ]) assert.throws(() => postingUrl(url), { code: "blocked" }, url);
  assert.equal(postingUrl(page + "#apply").href, page);
});

test("blocks non-global, mapped, transition and reserved addresses", () => {
  for (const ip of [
    "0.0.0.0", "10.10.0.1", "100.64.1.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "192.0.0.8",
    "192.168.0.1", "198.18.0.1", "198.51.100.2", "203.0.113.2", "224.0.0.1", "240.1.1.1", "255.255.255.255",
    "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::0808:0808", "fc00::1", "fe80::1", "ff02::1",
    "2001:db8::1", "2002::1", "3fff::1",
  ]) assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress(publicAddress), true);
  assert.equal(isPublicAddress("2606:4700::1111"), true);
});

test("uses the validated address for each connection and rejects mixed DNS answers", async () => {
  const safe = mockNetwork({ "/robots.txt": response(404), "/opening": response(200, { "content-type": "text/html" }, "<p>Public job</p>") });
  assert.equal((await safe.fetchPublic(page)).body, "<p>Public job</p>");
  assert.deepEqual(safe.connections.map((entry) => entry[1]), [publicAddress, publicAddress]);

  const mixed = mockNetwork({}, () => [publicAddress, "10.0.0.9"]);
  await assert.rejects(mixed.fetchPublic(page), { code: "blocked" });
  assert.deepEqual(mixed.connections, []);
});

test("rechecks DNS before the posting connection after reading robots.txt", async () => {
  let lookups = 0;
  const fixture = mockNetwork({ "/robots.txt": response(404) }, () => [lookups++ === 0 ? publicAddress : "127.0.0.2"]);
  await assert.rejects(fixture.fetchPublic(page), { code: "blocked" });
  assert.deepEqual(fixture.connections.map((entry) => entry[0]), ["https://jobs.fictional-careers.com/robots.txt"]);
});

test("rejects unsafe redirects before connecting, including API redirects to a different origin", async () => {
  for (const location of ["http://jobs.fictional-careers.com/elsewhere", "https://localhost/elsewhere", "https://other.fictional-careers.com/elsewhere"]) {
    const { fetchPublic, connections } = mockNetwork({
      "/robots.txt": response(404),
      "/opening": response(302, { location }),
    });
    await assert.rejects(fetchPublic(page, { sameOrigin: true }), { code: "blocked" });
    assert.equal(connections.length, 2);
  }
});

test("checks robots rules on a public redirect destination and enforces the redirect limit", async () => {
  const moved = mockNetwork({
    "/robots.txt": response(404),
    "/opening": response(302, { location: "https://other.fictional-careers.com/elsewhere" }),
    "/elsewhere": response(200, { "content-type": "text/html" }, "<p>Moved job</p>"),
  });
  assert.equal((await moved.fetchPublic(page)).body, "<p>Moved job</p>");
  assert.deepEqual(moved.connections.map((entry) => entry[0]), [
    "https://jobs.fictional-careers.com/robots.txt", page,
    "https://other.fictional-careers.com/robots.txt", "https://other.fictional-careers.com/elsewhere",
  ]);

  const looping = mockNetwork({ "/robots.txt": response(404), "/opening": response(302, { location: "/opening" }) });
  await assert.rejects(looping.fetchPublic(page), { code: "blocked" });
  assert.equal(looping.connections.length, 4);
});

test("honors robots exclusions and access restrictions", async () => {
  const excluded = mockNetwork({ "/robots.txt": response(200, { "content-type": "text/plain" }, "User-agent: *\nDisallow: /opening\n") });
  await assert.rejects(excluded.fetchPublic(page), { code: "restricted" });
  assert.equal(excluded.connections.length, 1);
  for (const status of [401, 403, 451]) {
    const { fetchPublic } = mockNetwork({ "/robots.txt": response(404), "/opening": response(status) });
    await assert.rejects(fetchPublic(page), { code: "restricted" });
  }
});

test("caps declared and streamed response size and rejects unexpected content types", async () => {
  for (const oversized of [
    response(200, { "content-type": "text/html", "content-length": "49" }),
    response(200, { "content-type": "text/html" }, "a".repeat(25), "b".repeat(24)),
  ]) {
    const { fetchPublic } = mockNetwork({ "/robots.txt": response(404), "/opening": oversized });
    await assert.rejects(fetchPublic(page), { code: "too-large" });
  }
  for (const headers of [
    { "content-type": "application/octet-stream" },
    { "content-type": "text/html", "content-encoding": "gzip" },
  ]) {
    const { fetchPublic } = mockNetwork({ "/robots.txt": response(404), "/opening": response(200, headers) });
    await assert.rejects(fetchPublic(page), { code: "unexpected-content" });
  }
});

test("enforces the deadline across DNS, robots and response body", async () => {
  const fetchPublic = createPublicFetcher({
    resolve: async () => [publicAddress],
    request: async (url, _address, signal) => {
      if (url.pathname === "/robots.txt") return response(404);
      return {
        ...response(200, { "content-type": "text/html" }),
        body: (async function* () {
          yield Buffer.from("partial");
          await new Promise<void>((resolve, reject) => {
            const hold = setTimeout(resolve, 500);
            signal.addEventListener("abort", () => { clearTimeout(hold); reject(signal.reason); }, { once: true });
          });
        })(),
      };
    },
  }, { ...limits, timeoutMs: 25 })();
  await assert.rejects(fetchPublic(page), { code: "timeout" });
});

test("limits concurrent and rolling requests with an idempotent release", () => {
  let time = 0;
  const acquire = createImportLimiter({ maxStarts: 2, maxActive: 1, now: () => time });
  const first = acquire();
  assert.ok(first.allowed);
  assert.deepEqual(acquire(), { allowed: false, retryAfter: 2 });
  first.release();
  const second = acquire();
  assert.ok(second.allowed);
  first.release();
  assert.deepEqual(acquire(), { allowed: false, retryAfter: 60 });
  second.release();
  time = 60_000;
  assert.ok(acquire().allowed);
});

test("validates the API request, bounds streaming inputs and emits retry headers", async () => {
  let imports = 0;
  const handler = createImportHandler(async (url) => {
    imports++;
    return { url, platform: "Job posting", details: { position: "Developer" }, inferred: {} };
  }, createImportLimiter({ maxStarts: 3 }), () => {});
  const send = (body: string, extra: HeadersInit = {}) => handler(new Request("http://localhost/api/job-import", {
    method: "POST", headers: { "content-type": "application/json", ...extra }, body,
  }));
  assert.equal((await send("{}", { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await send("{}", { "content-type": "text/plain" })).status, 415);
  assert.equal((await send("{}", { "content-length": "9000" })).status, 413);
  assert.equal((await send("x".repeat(9000))).status, 400);
  assert.equal((await send('{"url":42}')).status, 400);
  const success = await send(JSON.stringify({ url: page }));
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("Cache-Control"), "no-store");
  assert.equal((await success.json()).details.position, "Developer");
  const rejected = await send(JSON.stringify({ url: page }), { "x-forwarded-for": "203.0.113.5" });
  assert.equal(rejected.status, 429);
  assert.ok(rejected.headers.get("Retry-After"));
  assert.equal(imports, 1);
});

test("classifies upstream HTTP failures and keeps failing robots checks closed", async () => {
  for (const [status, code] of [[404, "not-found"], [410, "not-found"], [429, "upstream-rate-limited"], [503, "upstream-error"]] as const) {
    const { fetchPublic } = mockNetwork({
      "/robots.txt": response(404),
      "/opening": response(status, status === 429 ? { "retry-after": "14" } : {}),
    });
    await assert.rejects(fetchPublic(page), status === 429 ? { code, retryAfter: 14 } : { code });
  }
  for (const [robotsResponse, code] of [
    [response(403), "restricted"],
    [response(429, { "retry-after": "20" }), "upstream-rate-limited"],
    [response(503), "robots-unavailable"],
    [response(200, { "content-type": "text/html" }, "<title>Sign in</title>"), "robots-unavailable"],
  ] as const) {
    const { fetchPublic, connections } = mockNetwork({ "/robots.txt": robotsResponse });
    await assert.rejects(fetchPublic(page), { code });
    assert.equal(connections.length, 1);
  }
});

test("a shorter API budget closes the response without exhausting the shared deadline", async () => {
  let closed = false;
  const fetchPublic = createPublicFetcher({
    resolve: async () => [publicAddress],
    request: async (url, _address, signal) => {
      if (url.pathname === "/robots.txt") return response(404);
      if (url.pathname === "/opening") return response(200, { "content-type": "text/html" }, "<p>Posting</p>");
      return {
        ...response(200, { "content-type": "application/json" }),
        close: () => { closed = true; },
        body: (async function* () {
          yield Buffer.from('{"job":');
          await new Promise<void>((resolve, reject) => {
            const hold = setTimeout(resolve, 250);
            signal.addEventListener("abort", () => { clearTimeout(hold); reject(signal.reason); }, { once: true });
          });
        })(),
      };
    },
  }, { ...limits, timeoutMs: 400 })();
  await assert.rejects(fetchPublic("https://api.fictional-careers.com/opening-data", { accept: "json", timeoutMs: 15 }), { code: "timeout" });
  assert.equal(closed, true);
  assert.equal((await fetchPublic(page)).body, "<p>Posting</p>");
});

test("returns stable error codes and logs only bounded, privacy-safe diagnostics", async () => {
  const logs: unknown[] = [];
  const fetcher = createPublicFetcher({
    resolve: async () => [publicAddress],
    request: async (url) => {
      if (url.pathname === "/robots.txt") return response(404);
      if (url.pathname === "/opening") return response(302, { location: "/private-path?token=redirect-secret" });
      return response(200, { "content-type": "application/private-header", "x-sensitive": "private-header-value" }, "private response body");
    },
  }, limits);
  const handler = createImportHandler(async (url, signal, record) => {
    await fetcher(signal, record)(url);
    throw new ImportError("no-details");
  }, createImportLimiter(), (entry) => logs.push(entry));
  const request = (url: string) => new Request("http://localhost/api/job-import", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }),
  });
  const result = await handler(request(page + "?source=private-query"));
  assert.equal(result.status, 502);
  assert.equal((await result.json()).code, "unexpected-content");
  assert.equal(logs.length, 1);
  const serialized = JSON.stringify(logs);
  for (const privateValue of ["private-query", "private-path", "redirect-secret", "private-header", "fictional-careers.com", publicAddress, "private response body"]) {
    assert.ok(!serialized.includes(privateValue), privateValue);
  }
  assert.match(serialized, /"stage":"robots".*"upstreamStatus":404/);
  assert.match(serialized, /"stage":"posting".*"redirects":1.*"upstreamStatus":200.*"contentType":"other"/);
  assert.match(serialized, /"elapsedMs":\d+/);

  const limited = createImportHandler(async () => {
    throw new ImportError("upstream-rate-limited", 14);
  }, createImportLimiter(), () => {});
  const rateLimited = await limited(request(page));
  assert.equal(rateLimited.status, 429);
  assert.equal(rateLimited.headers.get("Retry-After"), "14");
  assert.equal((await rateLimited.json()).code, "upstream-rate-limited");
});
