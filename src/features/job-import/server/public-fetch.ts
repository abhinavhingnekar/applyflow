import { Resolver } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { checkServerIdentity } from "node:tls";
import type { IncomingHttpHeaders } from "node:http";
import robotsParser from "robots-parser";
import { contentKind, elapsedMs, type ImportStep, type RecordImportStep } from "./diagnostics";
import { ImportError } from "./errors";
import { isPublicAddress, postingUrl } from "./network-policy";

const userAgent = "ApplyFlowBot/1.0";
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const defaultLimits = { bytes: 1_500_000, robotsBytes: 500_000, redirects: 3, timeoutMs: 8_000 };
type Limits = typeof defaultLimits;
const acceptHeaders = {
  html: "text/html, application/xhtml+xml",
  json: "application/json",
  robots: "text/plain",
} as const;
type FetchOptions = { sameOrigin?: boolean; accept?: "html" | "json"; timeoutMs?: number };
export type WireResponse = { status: number; headers: IncomingHttpHeaders; body: AsyncIterable<Uint8Array>; close: () => void };
type Transport = {
  resolve: (host: string, signal: AbortSignal) => Promise<string[]>;
  request: (url: URL, address: string, signal: AbortSignal, accept: string) => Promise<WireResponse>;
};

async function resolvePublicHost(host: string, signal: AbortSignal) {
  const resolver = new Resolver({ timeout: 2_000, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const results = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
    return results.flatMap((result) => {
      if (result.status === "fulfilled") return result.value;
      const code = (result.reason as NodeJS.ErrnoException).code;
      if (code === "ENODATA" || code === "ENOTFOUND") return [];
      throw result.reason;
    });
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

function requestPinned(url: URL, address: string, signal: AbortSignal, accept: string): Promise<WireResponse> {
  return new Promise((resolve, reject) => {
    // Connect to the approved IP. Keep the original domain for TLS identity and HTTP routing.
    const outgoing = request({
      hostname: address,
      family: isIP(address),
      servername: url.hostname,
      rejectUnauthorized: true,
      checkServerIdentity: (_hostname, certificate) => checkServerIdentity(url.hostname, certificate),
      path: url.pathname + url.search,
      method: "GET",
      agent: false,
      signal,
      maxHeaderSize: 16_384,
      headers: {
        host: url.host,
        "user-agent": userAgent,
        accept,
        "accept-encoding": "identity",
      },
    }, (response) => {
      resolve({
        status: response.statusCode ?? 0,
        headers: response.headers,
        body: response,
        close: () => response.destroy(),
      });
    });
    outgoing.on("error", reject);
    outgoing.end();
  });
}

async function limitedText(response: WireResponse, maxBytes: number) {
  const declaredLength = response.headers["content-length"];
  if (declaredLength && Number(declaredLength) > maxBytes) throw new ImportError("too-large");
  const encoding = response.headers["content-encoding"];
  if (encoding && encoding.toLowerCase() !== "identity") throw new ImportError("unexpected-content");
  let size = 0;
  const chunks: Uint8Array[] = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new ImportError("too-large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size).toString("utf8").replace(/^\uFEFF/, "");
}

function nextLocation(response: WireResponse, current: URL) {
  const location = response.headers.location;
  if (!location) throw new ImportError("blocked");
  try {
    return postingUrl(new URL(location, current).href);
  } catch {
    throw new ImportError("blocked");
  }
}

function responseType(response: WireResponse) {
  return (response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
}

function retryDelay(value: string | string[] | undefined) {
  if (typeof value !== "string") return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1_000);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

function validateStatus(response: WireResponse, robots: boolean) {
  const { status, headers } = response;
  if (status === 429) throw new ImportError("upstream-rate-limited", retryDelay(headers["retry-after"]));
  if ([401, 403, 407, 451].includes(status)) throw new ImportError("restricted");
  if (status === 404 || status === 410) {
    if (robots) return;
    throw new ImportError("not-found");
  }
  if (robots ? status < 200 || status >= 300 : status !== 200) {
    throw new ImportError(robots ? "robots-unavailable" : "upstream-error");
  }
}

export function createPublicFetcher(
  transport: Transport = { resolve: resolvePublicHost, request: requestPinned },
  limits: Limits = defaultLimits,
) {
  return (clientSignal?: AbortSignal, record?: RecordImportStep) => {
    const deadline = AbortSignal.timeout(limits.timeoutMs);
    const overall = clientSignal ? AbortSignal.any([deadline, clientSignal]) : deadline;
    const robots = new Map<string, ReturnType<typeof robotsParser>>();

    async function trace<Result>(
      stage: ImportStep["stage"],
      signal: AbortSignal,
      action: (step: ImportStep) => Promise<Result>,
    ) {
      const started = performance.now();
      const step: ImportStep = { stage, elapsedMs: 0, redirects: 0, outcome: "ok" };
      try {
        signal.throwIfAborted();
        return await action(step);
      } catch (error) {
        const failure = error instanceof ImportError ? error
          : clientSignal?.aborted ? new ImportError("cancelled")
          : signal.aborted ? new ImportError("timeout")
          : new ImportError(stage === "robots" ? "robots-unavailable" : "unavailable");
        step.outcome = failure.code;
        throw failure;
      } finally {
        if (step.outcome === "ok") delete step.failurePhase;
        step.elapsedMs = elapsedMs(started);
        record?.(step);
      }
    }

    async function open(url: URL, signal: AbortSignal, accept: keyof typeof acceptHeaders, step: ImportStep) {
      delete step.upstreamStatus;
      delete step.contentType;
      step.failurePhase = "dns";
      signal.throwIfAborted();
      const addresses = await transport.resolve(url.hostname, signal);
      signal.throwIfAborted();
      if (!addresses.length) throw new ImportError(accept === "robots" ? "robots-unavailable" : "unavailable");
      if (addresses.some((address) => !isPublicAddress(address))) throw new ImportError("blocked");
      step.failurePhase = "connection";
      const response = await transport.request(url, addresses[0], signal, acceptHeaders[accept]);
      step.failurePhase = "response";
      step.upstreamStatus = response.status;
      step.contentType = contentKind(responseType(response));
      return response;
    }

    async function checkRobots(target: URL, signal: AbortSignal) {
      const cached = robots.get(target.origin);
      if (cached && cached.isAllowed(target.href, userAgent) !== false) return;
      await trace("robots", signal, async (step) => {
        let rules = cached;
        if (!rules) {
          let url = new URL("/robots.txt", target);
          for (let redirects = 0; ; redirects++) {
            const response = await open(url, signal, "robots", step);
            try {
              if (redirectStatuses.has(response.status)) {
                const next = nextLocation(response, url);
                if (redirects >= limits.redirects || next.origin !== target.origin) throw new ImportError("restricted");
                url = next;
                step.redirects = redirects + 1;
                continue;
              }
              validateStatus(response, true);
              if (response.status === 404 || response.status === 410) {
                rules = robotsParser(url.href, "");
              } else {
                if (step.contentType && step.contentType !== "plain-text") throw new ImportError("robots-unavailable");
                step.failurePhase = "body";
                const body = await limitedText(response, limits.robotsBytes);
                rules = robotsParser(url.href, body);
              }
              robots.set(target.origin, rules);
              break;
            } finally {
              response.close();
            }
          }
        }
        if (rules.isAllowed(target.href, userAgent) === false) throw new ImportError("restricted");
      });
    }

    return (input: string, options: FetchOptions = {}) => {
      const signal = options.timeoutMs === undefined ? overall
        : AbortSignal.any([overall, AbortSignal.timeout(options.timeoutMs)]);
      const accept = options.accept ?? "html";
      return trace(accept === "json" ? "provider-api" : "posting", signal, async (step) => {
        let url = postingUrl(input);
        const origin = url.origin;
        for (let redirects = 0; ; redirects++) {
          step.failurePhase = "robots";
          await checkRobots(url, signal);
          const response = await open(url, signal, accept, step);
          try {
            if (redirectStatuses.has(response.status)) {
              const next = nextLocation(response, url);
              if (redirects >= limits.redirects || (options.sameOrigin && origin !== next.origin)) {
                throw new ImportError("blocked");
              }
              url = next;
              step.redirects = redirects + 1;
              continue;
            }
            validateStatus(response, false);
            if (step.contentType !== accept) throw new ImportError("unexpected-content");
            step.failurePhase = "body";
            const body = await limitedText(response, limits.bytes);
            signal.throwIfAborted();
            return { url, body };
          } finally {
            response.close();
          }
        }
      });
    };
  };
}

export const publicFetcher = createPublicFetcher();
