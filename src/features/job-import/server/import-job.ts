import type { ImportedJob, JobDetails } from "../types";
import { elapsedMs, type ImportStep, type RecordImportStep } from "./diagnostics";
import { ImportError } from "./errors";
import { postingUrl } from "./network-policy";
import { completePosting, mergeDetails, parsePostingPage } from "./parse-posting";
import { identifyPlatform, normalizePostingUrl, platformEndpoint } from "./providers";
import { publicFetcher } from "./public-fetch";

const leverEnrichmentMs = 1_500;

function parseDetails(
  stage: Extract<ImportStep["stage"], "parse-posting" | "parse-provider">,
  parse: () => JobDetails,
  record?: RecordImportStep,
) {
  const started = performance.now();
  try {
    const details = parse();
    record?.({ stage, elapsedMs: elapsedMs(started), outcome: Object.values(details).some(Boolean) ? "ok" : "no-details" });
    return details;
  } catch (error) {
    const failure = error instanceof ImportError ? error : new ImportError("unexpected-content");
    record?.({ stage, elapsedMs: elapsedMs(started), outcome: failure.code });
    throw failure;
  }
}

export function createJobImporter(createFetcher = publicFetcher) {
  return async (input: string, signal?: AbortSignal, record?: RecordImportStep): Promise<ImportedJob> => {
    const requestedUrl = normalizePostingUrl(postingUrl(input));
    const fetchPublic = createFetcher(signal, record);
    const page = await fetchPublic(requestedUrl.href);
    const platform = identifyPlatform(page.url);
    const fromPage = parseDetails("parse-posting", () => parsePostingPage(page.body, page.url, platform), record);
    const hasUsablePage = Boolean(fromPage.position && (fromPage.description || fromPage.company));
    const endpoint = platformEndpoint(page.url);
    let fromApi: JobDetails = {};
    if (endpoint) {
      try {
        const result = await fetchPublic(endpoint.url, {
          sameOrigin: true,
          accept: "json",
          timeoutMs: platform === "Lever" && hasUsablePage ? leverEnrichmentMs : undefined,
        });
        fromApi = parseDetails("parse-provider", () => endpoint.parse(JSON.parse(result.body)), record);
      } catch (error) {
        // The posting's public HTML was already permitted. Keep it if the optional API is unavailable.
        if (!hasUsablePage || (error instanceof ImportError && error.code === "cancelled")) throw error;
      }
    }

    const combined = mergeDetails(fromPage, fromApi);
    // Use one source's complete set of salary fields to keep ranges and pay periods consistent.
    const pay = fromApi.salaryMin || fromApi.salaryMax ? fromApi
      : fromPage.salaryMin || fromPage.salaryMax ? fromPage
      : combined;
    const details = {
      ...combined,
      salaryMin: pay.salaryMin,
      salaryMax: pay.salaryMax,
      salaryCurrency: pay.salaryCurrency,
      compensation: pay.compensation,
    };
    if (!details.position || (!details.description && !details.company)) throw new ImportError("no-details");
    return { ...completePosting(details, platform, page.url), platform, url: page.url.href };
  };
}

export const importJob = createJobImporter();
