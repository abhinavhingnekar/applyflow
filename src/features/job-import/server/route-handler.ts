import { maxPostingUrlLength } from "../types";
import { elapsedMs, type ImportStep } from "./diagnostics";
import { ImportError, type ImportErrorCode } from "./errors";
import { importJob } from "./import-job";
import { createImportLimiter } from "./rate-limit";

const bodyLimit = 8_192;
const statuses: Record<ImportErrorCode, number> = {
  invalid: 400,
  blocked: 400,
  restricted: 403,
  "not-found": 404,
  "too-large": 422,
  "no-details": 422,
  "upstream-rate-limited": 429,
  cancelled: 499,
  unavailable: 502,
  "upstream-error": 502,
  "unexpected-content": 502,
  "robots-unavailable": 502,
  timeout: 504,
};

type ImportLog = { outcome: ImportErrorCode | "ok"; elapsedMs: number; steps: ImportStep[] };

function logImport(entry: ImportLog) {
  console.info(JSON.stringify({ event: "job-import", ...entry }));
}

async function readUrl(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new ImportError("invalid");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const deadline = AbortSignal.timeout(3_000);
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  deadline.addEventListener("abort", cancel, { once: true });
  request.signal.addEventListener("abort", cancel, { once: true });
  let size = 0;
  let body = "";
  try {
    request.signal.throwIfAborted();
    while (true) {
      const { value, done } = await reader.read();
      deadline.throwIfAborted();
      request.signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > bodyLimit) {
        cancel();
        throw new ImportError("invalid");
      }
      body += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(body + decoder.decode());
    if (!data || typeof data !== "object" || !("url" in data) || typeof data.url !== "string"
      || !data.url.trim() || data.url.length > maxPostingUrlLength) throw new ImportError("invalid");
    return data.url.trim();
  } catch {
    throw new ImportError("invalid");
  } finally {
    deadline.removeEventListener("abort", cancel);
    request.signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function createImportHandler(runImport = importJob, acquire = createImportLimiter(), log = logImport) {
  return async (request: Request) => {
    const json = (body: unknown, status: number, headers?: Record<string, string>) =>
      Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
    if (request.headers.get("sec-fetch-site") === "cross-site") return json({ error: "Send import requests from ApplyFlow." }, 403);
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ error: "Send a JSON request containing a job posting URL." }, 415);
    }
    const length = request.headers.get("content-length");
    if (length && Number(length) > bodyLimit) return json({ error: "The job posting URL is too long." }, 413);
    const slot = acquire();
    if (!slot.allowed) {
      return json({ code: "import-rate-limited", error: "Too many imports. Try again shortly." }, 429, { "Retry-After": String(slot.retryAfter) });
    }

    const started = performance.now();
    const steps: ImportStep[] = [];
    let outcome: ImportLog["outcome"] = "ok";
    try {
      return json(await runImport(await readUrl(request), request.signal, (step) => steps.push(step)), 200);
    } catch (error) {
      const failure = error instanceof ImportError ? error : new ImportError("unavailable");
      outcome = failure.code;
      const headers = failure.retryAfter === undefined ? undefined : { "Retry-After": String(failure.retryAfter) };
      return json({ code: failure.code, error: failure.message }, statuses[failure.code], headers);
    } finally {
      slot.release();
      log({ outcome, elapsedMs: elapsedMs(started), steps });
    }
  };
}
