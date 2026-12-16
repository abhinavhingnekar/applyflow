import { maxDescriptionLength, type JobDetails } from "./types";

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [value];

export function text(value: unknown, max = 300) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : undefined;
}

export function cleanDescription(value: string) {
  return value.replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[\t\u00a0 ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n")
    .trim().slice(0, maxDescriptionLength) || undefined;
}

export function identifier(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : text(value, 150) || undefined;
}

const optionKey = (value: unknown) => text(value)?.toLowerCase().replace(/[_-]+/g, " ");

export function arrangement(value: unknown): JobDetails["arrangement"] {
  switch (optionKey(value)) {
    case "telecommute": case "remote": case "fully remote": return "Remote";
    case "hybrid": return "Hybrid";
    case "on site": case "onsite": case "in office": case "in person": return "On-site";
  }
}

export function employment(value: unknown): JobDetails["employment"] {
  const options = list(value).map((entry) => {
    switch (optionKey(entry)) {
      case "full time": return "Full-time";
      case "part time": return "Part-time";
      case "contract": case "contractor": return "Contract";
      case "intern": case "internship": return "Internship";
      case "temporary": case "temp": return "Temporary";
    }
  });
  const unique = [...new Set(options)];
  return unique.length === 1 ? unique[0] : undefined;
}

export function roleLevel(value: unknown): JobDetails["level"] {
  switch (optionKey(value)) {
    case "intern": case "internship": return "Intern";
    case "entry": case "entry level": case "junior": return "Entry";
    case "mid level": return "Mid-level";
    case "senior": case "sr": return "Senior";
    case "lead": return "Lead";
    case "manager": return "Manager";
    case "director": return "Director";
    case "executive": return "Executive";
  }
}

export function sponsorship(value: unknown): JobDetails["sponsorship"] {
  if (value === true || /^(?:yes|available|provided|offered)$/i.test(text(value) ?? "")) return "Available";
  if (value === false || /^(?:no|unavailable|not available|not provided|not offered)$/i.test(text(value) ?? "")) return "Unavailable";
}

export function payFrequency(value: unknown): JobDetails["compensation"] {
  switch (optionKey(value)) {
    case "year": case "yearly": case "annual": case "annually": case "per year": case "annum": case "per annum": return "Annual";
    case "hour": case "hourly": case "per hour": return "Hourly";
  }
}

function amount(value: unknown) {
  if (typeof value !== "number" && (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value.trim()))) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= Number.MAX_SAFE_INTEGER
    && /^\d+(?:\.\d{1,2})?$/.test(String(parsed)) ? String(parsed) : undefined;
}

export function salary(minimum: unknown, maximum: unknown, frequency: unknown, currency: unknown): JobDetails {
  const salaryMin = amount(minimum);
  const salaryMax = amount(maximum);
  const compensation = payFrequency(frequency);
  const currencyCode = text(currency, 12)?.toUpperCase();
  if (salaryMin && salaryMax && Number(salaryMin) > Number(salaryMax)) return {};
  // The tracker supports annual and hourly pay. Don't attach an unsupported period to imported amounts.
  if (text(frequency) && !compensation) return {};
  return {
    ...(salaryMin ? { salaryMin } : {}),
    ...(salaryMax ? { salaryMax } : {}),
    ...(compensation ? { compensation } : {}),
    ...((salaryMin || salaryMax) && currencyCode && /^[A-Z]{3}$/.test(currencyCode) ? { salaryCurrency: currencyCode } : {}),
  };
}

export function structuredSalary(value: unknown, currency?: unknown): JobDetails {
  if (Array.isArray(value)) return value.length === 1 ? structuredSalary(value[0], currency) : {};
  const monetary = record(value);
  const range = record(monetary.value);
  const fixed = range.value ?? (typeof monetary.value !== "object" ? monetary.value : undefined)
    ?? (typeof value === "number" ? value : undefined);
  return salary(range.minValue ?? monetary.minValue ?? fixed, range.maxValue ?? monetary.maxValue ?? fixed,
    range.unitText ?? monetary.unitText, monetary.currency ?? currency);
}
