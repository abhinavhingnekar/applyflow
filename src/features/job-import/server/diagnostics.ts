import type { ImportErrorCode } from "./errors";

type ContentKind = "html" | "json" | "plain-text" | "other";

export type ImportStep = {
  stage: "robots" | "posting" | "provider-api" | "parse-posting" | "parse-provider";
  elapsedMs: number;
  redirects?: number;
  upstreamStatus?: number;
  contentType?: ContentKind;
  failurePhase?: "robots" | "dns" | "connection" | "body" | "response";
  outcome: "ok" | ImportErrorCode;
};

export type RecordImportStep = (step: ImportStep) => void;

export function contentKind(type: string): ContentKind | undefined {
  if (!type) return undefined;
  if (type === "text/html" || type === "application/xhtml+xml") return "html";
  if (type === "application/json" || type.endsWith("+json")) return "json";
  if (type === "text/plain") return "plain-text";
  return "other";
}

export function elapsedMs(started: number) {
  return Math.round(performance.now() - started);
}
