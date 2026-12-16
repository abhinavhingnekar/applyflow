import { isText, type Document, type Element } from "domhandler";
import { ImportError } from "./errors";
import type { ExtractedJob, JobDetails } from "../types";
import { extractDescriptionDetails } from "../description-details";
import { arrangement, employment, identifier, list, record, roleLevel, sponsorship, structuredSalary, text } from "../values";
import { description, elementDescription, elements, elementValue, findElement, parseHtml } from "./content";

function joinDistinct(parts: (string | undefined)[], separator: string) {
  return text([...new Set(parts.filter(Boolean))].join(separator), 600) || undefined;
}

function jobLocation(value: unknown) {
  return joinDistinct(list(value).map((entry) => {
    const place = record(entry);
    if (typeof place.address === "string") return text(place.address);
    const address = record(place.address);
    return joinDistinct([
      text(address.addressLocality), text(address.addressRegion),
      text(address.addressCountry) || text(record(address.addressCountry).name),
    ], ", ") ?? text(place.name) ?? text(entry);
  }), " · ");
}

function mapPosting(posting: Record<string, unknown>): JobDetails {
  return {
    company: text(record(posting.hiringOrganization).name),
    jobId: identifier(record(posting.identifier).value ?? posting.identifier),
    position: text(posting.title),
    level: roleLevel(posting.seniorityLevel ?? posting.experienceLevel),
    location: jobLocation(posting.jobLocation) ?? jobLocation(posting.applicantLocationRequirements),
    arrangement: arrangement(posting.jobLocationType ?? posting.workplaceType),
    employment: employment(posting.employmentType),
    sponsorship: sponsorship(posting.visaSponsorship),
    description: description(posting.description),
    ...structuredSalary(posting.baseSalary, posting.salaryCurrency),
  };
}

function schemaPostings(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(schemaPostings);
  const entry = record(value);
  const isPosting = list(entry["@type"]).some((type) => typeof type === "string" && /^(?:https?:\/\/schema\.org\/)?JobPosting$/.test(type));
  return [...(isPosting ? [entry] : []), ...schemaPostingsGraph(entry["@graph"]), ...schemaPostingsGraph(entry.mainEntity)];
}

function schemaPostingsGraph(value: unknown) {
  return value && typeof value === "object" ? schemaPostings(value) : [];
}

function normalizedReference(value: unknown, base: URL) {
  const reference = text(value, 2_048) || text(record(value)["@id"], 2_048);
  if (!reference) return undefined;
  try {
    const url = new URL(reference, base);
    return url.origin + url.pathname.replace(/\/$/, "");
  } catch {
    return undefined;
  }
}

function selectPosting(document: Document, page: URL) {
  const candidates: Record<string, unknown>[] = [];
  for (const element of elements(document)) {
    if (element.name !== "script" || element.attribs.type?.toLowerCase() !== "application/ld+json") continue;
    try {
      const json = element.children.filter(isText).map((node) => node.data).join("");
      candidates.push(...schemaPostings(JSON.parse(json)));
    } catch {
      // A malformed data block should not hide other valid metadata.
    }
  }
  const canonicalLink = findElement(document, ({ name, attribs }) => name === "link" && attribs.rel === "canonical");
  const canonical = normalizedReference(canonicalLink?.attribs.href, page);
  const pageReference = normalizedReference(page.href, page);
  const matching = candidates.filter((entry) => {
    const reference = normalizedReference(entry.url ?? entry.mainEntityOfPage, page);
    return reference && (reference === pageReference || (canonical?.startsWith(page.origin + "/") && reference === canonical));
  });
  if (matching.length === 1) return { posting: matching[0], ambiguous: false };
  if (candidates.length === 1 && !normalizedReference(candidates[0].url ?? candidates[0].mainEntityOfPage, page)) {
    return { posting: candidates[0], ambiguous: false };
  }
  return { posting: undefined, ambiguous: candidates.length > 1 };
}

function hasClass(element: Element, name: string) {
  return element.attribs.class?.split(/\s+/).includes(name);
}

function automationId(id: string) {
  return ({ attribs }: Element) => attribs["data-automation-id"] === id;
}

const platformDescription: Record<string, (element: Element) => unknown> = {
  Greenhouse: (element) => element.attribs.id === "content" || hasClass(element, "job__description"),
  Lever: (element) => hasClass(element, "posting-description") || hasClass(element, "section-wrapper")
    || element.attribs["data-qa"] === "job-description",
  Workday: automationId("jobPostingDescription"),
  "Job posting": () => false,
};

export function parsePostingPage(html: string, page: URL, platform: keyof typeof platformDescription): JobDetails {
  const document = parseHtml(html);
  const accessTitle = elementValue(findElement(document, ({ name }) => name === "title"));
  const challengeIds = new Set(["challenge-form", "cf-challenge-running", "px-captcha"]);
  if (findElement(document, ({ attribs }) => challengeIds.has(attribs.id))
    || /^(?:just a moment|access denied|attention required|sign in|log in|verify (?:you are human|your identity))\b/i.test(accessTitle ?? "")) {
    throw new ImportError("restricted");
  }

  const { posting, ambiguous } = selectPosting(document, page);
  if (ambiguous) return {};
  const scope = findElement(document, ({ attribs }) => attribs.itemtype?.endsWith("/JobPosting") ?? false);
  const propertyElement = (property: string) => findElement(scope, ({ attribs }) => attribs.itemprop === property);
  const property = (name: string) => elementValue(propertyElement(name));
  const body = elementDescription(propertyElement("description"))
    || elementDescription(findElement(document, (element) => Boolean(platformDescription[platform](element))))
    || elementDescription(findElement(document, (element) => Boolean(element.attribs.id === "job-description"
      || hasClass(element, "job-description") || element.attribs["data-testid"] === "job-description")));

  const workday = platform === "Workday";
  const workdayValue = (id: string) => {
    const section = findElement(document, automationId(id));
    return elementValue(findElement(section, ({ name }) => name === "dd"));
  };
  // Require job-specific markup before considering a visible heading a job title.
  const titleNode = (workday && findElement(document, automationId("jobPostingHeader")))
    || findElement(document, ({ name }) => name === "h1");
  const companyName = elementValue(findElement(propertyElement("hiringOrganization"), ({ attribs }) => attribs.itemprop === "name"));
  const fallback: JobDetails = {
    company: companyName || property("hiringOrganization")
      || elementValue(findElement(document, ({ name, attribs }) => name === "meta" && attribs.property === "og:company_name")),
    jobId: property("identifier") || (workday ? elementValue(findElement(document, automationId("requisitionId"))) : undefined),
    position: property("title") || (body ? elementValue(titleNode) : undefined),
    level: roleLevel(property("seniorityLevel")),
    location: property("jobLocation") || (workday ? workdayValue("locations") : undefined),
    arrangement: arrangement(property("jobLocationType") || (workday ? workdayValue("remoteType") : undefined)),
    employment: employment(property("employmentType") || (workday ? workdayValue("time") : undefined)),
    sponsorship: sponsorship(property("visaSponsorship")),
    description: body,
  };
  if (!body && !scope) return posting ? mapPosting(posting) : {};
  return mergeDetails(fallback, posting ? mapPosting(posting) : {});
}

export function mergeDetails(...sources: JobDetails[]): JobDetails {
  return Object.fromEntries(sources.flatMap((source) => Object.entries(source).filter(([, value]) => value)));
}

export function completePosting(details: JobDetails, platform: keyof typeof platformDescription, page: URL): ExtractedJob {
  const result = extractDescriptionDetails(mergeDetails(details));
  if (!result.details.jobId && platform === "Workday") {
    const pathId = /_([A-Z]{1,10}[-_]?\d{3,}|\d{5,})\/?$/i.exec(page.pathname)?.[1];
    if (pathId) {
      result.details.jobId = pathId;
      result.inferred.jobId = "From the Workday posting URL";
    }
  }
  return result;
}
