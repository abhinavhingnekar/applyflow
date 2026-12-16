import type { ImportedJob, JobDetails } from "../types";
import { arrangement, cleanDescription, employment, identifier, list, record, roleLevel, salary, sponsorship, text } from "../values";
import { description } from "./content";

const greenhouse = new Set(["boards.greenhouse.io", "job-boards.greenhouse.io", "boards.eu.greenhouse.io", "job-boards.eu.greenhouse.io"]);
const lever = new Set(["jobs.lever.co", "jobs.eu.lever.co"]);
const leverPath = /^\/([\w-]+)\/([a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12})(?:\/(apply))?\/?$/i;
const workday = /(?:^|\.)myworkdayjobs\.com$|(?:^|\.)myworkdaysite\.com$/;

export function normalizePostingUrl(url: URL) {
  if (!lever.has(url.hostname)) return url;
  const match = leverPath.exec(url.pathname);
  if (!match?.[3]) return url;
  const posting = new URL(url.href);
  posting.pathname = `/${match[1]}/${match[2]}`;
  return posting;
}

export function identifyPlatform(page: URL): ImportedJob["platform"] {
  if (greenhouse.has(page.hostname)) return "Greenhouse";
  if (lever.has(page.hostname)) return "Lever";
  if (workday.test(page.hostname)) return "Workday";
  return "Job posting";
}

export function platformEndpoint(page: URL) {
  const platform = identifyPlatform(page);
  if (platform === "Greenhouse") {
    const match = /^\/([\w-]+)\/jobs\/(\d+)\/?$/.exec(page.pathname);
    if (!match) return;
    const [, board, id] = match;
    const host = page.hostname.includes(".eu.") ? "boards-api.eu.greenhouse.io" : "boards-api.greenhouse.io";
    return { url: `https://${host}/v1/boards/${board}/jobs/${id}?pay_transparency=true`, parse: parseGreenhouse };
  }
  if (platform === "Lever") {
    const match = leverPath.exec(page.pathname);
    if (!match || match[3]) return;
    const [, site, id] = match;
    const host = page.hostname === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
    return { url: `https://${host}/v0/postings/${site}/${id}`, parse: parseLever };
  }
}

function structuredFields(job: Record<string, unknown>): JobDetails {
  return {
    level: roleLevel(job.seniorityLevel),
    arrangement: arrangement(job.workplaceType),
    sponsorship: sponsorship(job.visaSponsorship),
  };
}

export function parseGreenhouse(payload: unknown): JobDetails {
  const job = record(payload);
  if (!text(job.title)) return {};
  const ranges = list(job.pay_input_ranges).filter(Boolean);
  const pay = ranges.length === 1 ? record(ranges[0]) : {};
  const cents = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) ? value / 100 : undefined;
  return {
    ...structuredFields(job),
    company: text(job.company_name),
    jobId: identifier(job.requisition_id) ?? identifier(job.id),
    position: text(job.title),
    location: text(record(job.location).name),
    employment: employment(job.employment_type),
    description: description(job.content),
    ...salary(cents(pay.min_cents), cents(pay.max_cents), pay.interval, pay.currency_type ?? pay.currency),
  };
}

export function parseLever(payload: unknown): JobDetails {
  const job = record(payload);
  if (!text(job.text)) return {};
  const categories = record(job.categories);
  const range = record(job.salaryRange);
  const locations = [...new Set([categories.location, ...list(categories.allLocations)].map((location) => text(location)).filter(Boolean))];
  const sections = [
    description(job.description) || (typeof job.descriptionPlain === "string" ? cleanDescription(job.descriptionPlain) : undefined),
    ...list(job.lists).map((entry) => {
      const { text: heading, content } = record(entry);
      const body = description(typeof content === "string" ? `<ul>${content}</ul>` : undefined);
      return body ? [text(heading), body].filter(Boolean).join("\n") : undefined;
    }),
    description(job.salaryDescription),
    description(job.additional) || (typeof job.additionalPlain === "string" ? cleanDescription(job.additionalPlain) : undefined),
  ];
  return {
    ...structuredFields(job),
    company: text(job.companyName),
    jobId: identifier(job.id),
    position: text(job.text),
    location: text(locations.join(" · "), 600) || undefined,
    employment: employment(categories.commitment),
    description: cleanDescription(sections.filter(Boolean).join("\n\n")),
    ...salary(range.min, range.max, range.interval, range.currency),
  };
}
