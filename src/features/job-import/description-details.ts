import { maxDescriptionLength, type ExtractedJob, type JobDetails } from "./types";
import { arrangement, cleanDescription, employment, identifier, roleLevel, salary, sponsorship, text } from "./values";

const explicitVisa = /\b(?:visa sponsorship|sponsorship (?:for (?:an? )?)?(?:work|employment) visas?)\s*(?:is |will be |may be )?(not available|not provided|not offered|unavailable|available|provided|offered)\b(?!\s+(?:at some|only if|on a case|for some|in some|subject to))/gi;
const noVisa = /\b(?:will not|won't|cannot|can not|do not|does not) (?:provide |offer |support )?(?:visa sponsorship|sponsor (?:(?:a |an )?(?:new )?(?:applicant|candidate)s? for (?:employment|work) authori[sz]ation|(?:work |employment )?visas))\b|\bno (?:work |employment )?visa sponsorship\b/i;

const currencyCode = String.raw`(?:USD|CAD|GBP|EUR|AUD|NZD|CHF|JPY)`;
const amountPattern = String.raw`(?:\d{1,3}(?:,\d{3}){1,3}|\d{1,12})(?:\.\d{1,2})?(?!\d|[.,]\d)`;
const rangePattern = String.raw`(?<![\w.,])(?:(?<leftCurrency>${currencyCode})\s{0,4})?(?<leftSymbol>[$€£])?\s{0,4}(?<left>${amountPattern})(?<leftK>\s{0,4}k\b)?\s{0,4}(?:–|—|-|to)\s{0,4}(?<rightSymbol>[$€£])?\s{0,4}(?<right>${amountPattern})(?<rightK>\s{0,4}k\b)?(?:\s{0,4}(?<rightCurrency>${currencyCode})\b)?`;
const payPeriod = String.raw`(?:per (?:year|annum|hour|month|week|day|shift)|annual(?:ly)?|hourly|monthly|biweekly|weekly|daily|/\s{0,2}(?:yr|year|hr|hour|mo|month|wk|week|day|shift))\b`;
const explicitRange = new RegExp(String.raw`${rangePattern}\s{0,4}(?<unit>${payPeriod})`, "gi");
const locationRange = new RegExp(String.raw`,\s*(?<region>[A-Z]\.?[A-Z]\.?)\s*:\s*${rangePattern}(?:\s{0,4}(?<unit>${payPeriod}))?`, "gi");
const locationPayHeading = /\b(annual(?:ized)?|hourly)\s+(?:base\s+)?(?:salar(?:y|ies)|pay|wages?|compensation)\b[^.!?]{0,90}?\bby location\b/gi;
const endOfLocationPay = /\b(?:candidates hired to work in other locations|this role is (?:also )?eligible for|(?:annual )?(?:bonus|incentive|commission|equity)(?: (?:pay|targets?|eligibility|ranges?|compensation))?\s*:|bonus targets are separate\b|benefits\s*:)/i;
const unparsedPay = /\p{Sc}\s*\d|\b(?:USD|CAD|EUR|GBP|AUD|NZD|CHF|JPY)\s*\d|\d[\d.,]*\s*(?:–|—|-|\bto\b)\s*\d|,\s*[A-Za-z]\.?[A-Za-z]\.?\s*:/u;
const locationAbbreviation = /\b(?:St|Ste|Mt|Ft|N|S|E|W)\.|\b(?:[A-Z]\.){2,}/gi;
const usStates = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const canadaProvinces = new Set("AB BC MB NB NL NS NT NU ON PE QC SK YT".split(" "));

function rangeDetails(match: RegExpMatchArray, defaultUnit?: string, region?: string): JobDetails {
  const groups = match.groups;
  if (!groups) return {};
  const { left, right, leftK, rightK, leftCurrency, rightCurrency, leftSymbol, rightSymbol, unit } = groups;
  const reportedPeriod = unit ?? defaultUnit;
  if (!reportedPeriod) return {};
  const toAmount = (value: string, thousands: string | undefined) => Number(value.replace(/,/g, "")) * (thousands ? 1_000 : 1);
  if (Boolean(leftK) !== Boolean(rightK) || (leftSymbol && rightSymbol && leftSymbol !== rightSymbol)
    || (leftCurrency && rightCurrency && leftCurrency.toUpperCase() !== rightCurrency.toUpperCase())) return {};
  const compensation = (value: string) => /year|annua|annum|yr/i.test(value) ? "Annual"
    : /hour|\bhr\b/i.test(value) ? "Hourly" : undefined;
  const frequency = compensation(reportedPeriod);
  if (!frequency || (unit && defaultUnit && frequency !== compensation(defaultUnit))) return {};

  const symbol = leftSymbol || rightSymbol;
  const currency = leftCurrency ?? rightCurrency ?? (symbol === "€" ? "EUR" : symbol === "£" ? "GBP"
    : symbol === "$" && region && usStates.has(region) ? "USD"
    : symbol === "$" && region && canadaProvinces.has(region) ? "CAD" : undefined);
  return salary(toAmount(left, leftK), toAmount(right, rightK), frequency, currency);
}

function locationSalary(body: string, heading: RegExpMatchArray) {
  const afterHeading = body.slice(heading.index! + heading[0].length);
  const section = afterHeading.split(endOfLocationPay, 1)[0];
  const matches = [...section.matchAll(locationRange)];
  const last = matches.at(-1);
  if (!last) return {};
  const tail = section.slice(last.index + last[0].length);
  if (unparsedPay.test(tail)) return {};

  // Workday can flatten the rows and their "for <job title>" suffixes onto one line.
  const role = /^\s*(for\s+[^.!?\n]{1,90})(?=[.!?\n]|$)/i.exec(tail)?.[1].trim().toLowerCase();
  const ranges: JobDetails[] = [];
  let previousEnd = 0;
  for (const match of matches) {
    const gap = section.slice(previousEnd, match.index);
    if (unparsedPay.test(gap) || gap.length > (ranges.length ? 160 : 1_000)) return {};
    if (ranges.length) {
      const separator = gap.trimStart();
      if (role && !separator.toLowerCase().startsWith(role + " ") && !separator.toLowerCase().startsWith(role + "\n")) return {};
      const location = role ? separator.slice(role.length) : separator;
      if (/^for\b/i.test(location.trimStart()) || !/^[\p{L}\p{M}\s'’&,()/•;–-]+$/u.test(location.replace(locationAbbreviation, ""))) return {};
      if (/\b(?:bonus|incentive|equity|commission)\b/i.test(location)) return {};
    }
    const region = match.groups?.region.replace(/\./g, "").toUpperCase();
    const details = rangeDetails(match, heading[1], region);
    if (!details.salaryMin || !details.salaryMax || !details.salaryCurrency) return {};
    ranges.push(details);
    previousEnd = match.index + match[0].length;
  }

  const first = ranges[0];
  if (!first || ranges.some((range) => range.salaryCurrency !== first.salaryCurrency || range.compensation !== first.compensation)) return {};
  return salary(Math.min(...ranges.map(({ salaryMin }) => Number(salaryMin))),
    Math.max(...ranges.map(({ salaryMax }) => Number(salaryMax))), first.compensation, first.salaryCurrency);
}

function explicitPayRanges(body: string) {
  return [...body.matchAll(explicitRange)].filter((match) => {
    const prefix = body.slice(Math.max(0, match.index - 55), match.index);
    return match.groups?.leftCurrency || match.groups?.rightCurrency || /[$€£]/.test(match[0])
      || /\b(?:salary|compensation|(?:base )?pay|wage)(?: range)?[ \t]*:[ \t]*$/i.test(prefix);
  });
}

const copiedLabels = {
  company: /^(?:company(?: name)?|employer|hiring organi[sz]ation)$/,
  position: /^(?:job title|position(?: title)?|posting title|role title)$/,
  jobId: /^(?:job (?:id|identification|number|requisition id)|requisition (?:id|number)|posting id)$/,
  location: /^(?:job location|location|primary location|locations)$/,
  level: /^(?:role level|seniority(?: level)?|career level)$/,
  arrangement: /^(?:work arrangement|workplace type|work model|remote type)$/,
  employment: /^(?:employment type|job type|job schedule|schedule|time type)$/,
  sponsorship: /^(?:visa sponsorship|work visa sponsorship|sponsorship)$/,
} as const;

function labeledValues(lines: string[], label: RegExp, allowInlineId = false) {
  const values: string[] = [];
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].replace(/^•\s*/, "");
    const colon = line.indexOf(":");
    const key = (colon === -1 ? line : line.slice(0, colon)).trim().toLowerCase();
    if (!label.test(key)) {
      if (allowInlineId && colon === -1) {
        const inline = /^(.+?)\s+([\w][\w./-]{0,79})$/.exec(line);
        if (inline && label.test(inline[1].toLowerCase())) values.push(inline[2]);
      }
      continue;
    }
    const value = colon === -1 || !line.slice(colon + 1).trim() ? lines[index + 1] : line.slice(colon + 1);
    if (!value || Object.values(copiedLabels).some((other) => other.test(value.split(":")[0].trim().toLowerCase()))) continue;
    values.push(value.trim());
  }
  return values;
}

function unique(values: (string | undefined)[]) {
  const distinct = new Map(values.filter((value) => value !== undefined).map((value) => [value.toLowerCase(), value]));
  return distinct.size === 1 ? distinct.values().next().value : undefined;
}

function copiedTitleHeading(lines: string[]) {
  const metadata = /^(?:location(?:s)?|date posted|apply by|contract type|job type|job id|requisition id)(?:\s|:|$)/i;
  const metadataIndex = lines.slice(0, 12).findIndex((line, index) => metadata.test(line) && metadata.test(lines[index + 1] ?? ""));
  const heading = lines[metadataIndex > 0 ? metadataIndex - 1 : 0] ?? "";
  if (heading.length <= 110 && !/[.:!?]$/.test(heading)
    && /\b(?:product owner|engineer|developer|designer|analyst|associate|specialist|manager|director|coordinator|consultant|architect|recruiter|scientist)\b/i.test(heading)
    && !/^(?:about |we |you |apply |job description)/i.test(heading)) return heading;
}

export function extractDescriptionDetails(details: JobDetails, fromPaste = false): ExtractedJob {
  const inferred: ExtractedJob["inferred"] = {};
  const result = { ...details };
  const body = result.description ?? "";
  const lines = body.split("\n").filter(Boolean);
  const source = fromPaste ? "From the pasted job description" : "From the job description";
  const assign = <Key extends keyof JobDetails>(key: Key, value: JobDetails[Key], reason = source) => {
    if (value && !result[key]) {
      result[key] = value;
      inferred[key] = reason;
    }
  };
  const labeled = (key: keyof typeof copiedLabels) => labeledValues(lines, copiedLabels[key]);

  if (fromPaste) {
    assign("company", unique(labeled("company").map((value) => text(value))));
    const ids = labeledValues(lines, copiedLabels.jobId, true);
    assign("jobId", unique(ids.map((value) => /^[\w][\w./-]{0,79}$/.test(value) ? identifier(value) : undefined)));
    assign("location", unique(labeled("location").map((value) => text(value))));
    const titles = labeled("position");
    assign("position", unique(titles.map((value) => text(value))));
    if (!titles.length && result.jobId) assign("position", copiedTitleHeading(lines));
    assign("level", roleLevel(unique(labeled("level").map(roleLevel))));
  }
  const titlePrefix = /^(intern(?:ship)?|entry[ -]level|junior|mid[ -]level|senior|sr\.?|lead|director|executive)\s/i.exec(result.position ?? "")?.[1];
  assign("level", roleLevel(titlePrefix?.replace(/\.$/, "")), "From the position title");
  assign("arrangement", unique(labeled("arrangement").map(arrangement)));
  assign("employment", unique(labeled("employment").map((value) => employment(value))));

  const statements = [
    ...labeled("sponsorship").map(sponsorship),
    ...[...body.matchAll(explicitVisa)].map((match) => sponsorship(match[1])),
    ...(noVisa.test(body) ? ["Unavailable" as const] : []),
  ];
  const visaOptions = [...new Set(statements.filter(Boolean))];
  if (visaOptions.length === 1) assign("sponsorship", visaOptions[0]);

  let salaryNeedsReview;
  if (!result.salaryMin || !result.salaryMax) {
    const headings = [...body.matchAll(locationPayHeading)];
    const explicit = headings.length ? [] : explicitPayRanges(body);
    const unlabeledLocationTable = !headings.length && [...body.matchAll(locationRange)].length > 1;
    let pay: JobDetails = {};
    if (headings.length === 1 && body.length < maxDescriptionLength) pay = locationSalary(body, headings[0]);
    if (explicit.length === 1 && !unlabeledLocationTable) pay = rangeDetails(explicit[0]);
    const paySource = headings.length ? "Across the locations listed in the job description" : source;
    const salaryMentioned = headings.length > 0 || explicit.length > 0 || unlabeledLocationTable || Boolean(result.salaryMin || result.salaryMax)
      || (/\b(?:salary|wages?|(?:base )?pay|compensation)\b/i.test(body) && unparsedPay.test(body));
    // Fill both bounds from the same source. Preserve a reported period or currency only if it agrees.
    if (pay.salaryMin && pay.salaryMax && (!result.compensation || result.compensation === pay.compensation)
      && (!result.salaryCurrency || result.salaryCurrency === pay.salaryCurrency)) {
      delete result.salaryMin;
      delete result.salaryMax;
      for (const key of ["salaryMin", "salaryMax", "salaryCurrency", "compensation"] as const) assign(key, pay[key], paySource);
    } else if (salaryMentioned) {
      delete result.salaryMin;
      delete result.salaryMax;
      salaryNeedsReview = true as const;
    }
  }
  return { details: result, inferred, ...(salaryNeedsReview ? { salaryNeedsReview } : {}) };
}

export function parsePastedJobDescription(description: string) {
  return extractDescriptionDetails({ description: cleanDescription(description) }, true);
}
