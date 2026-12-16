import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parsePastedJobDescription } from "../src/features/job-import/description-details";
import { ImportError } from "../src/features/job-import/server/errors";
import { createJobImporter } from "../src/features/job-import/server/import-job";
import { completePosting, parsePostingPage } from "../src/features/job-import/server/parse-posting";
import { parseGreenhouse, parseLever, platformEndpoint } from "../src/features/job-import/server/providers";
import { createPublicFetcher, type WireResponse } from "../src/features/job-import/server/public-fetch";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/job-import/${name}`, import.meta.url), "utf8");

function response(status: number, type?: string, body = ""): WireResponse {
  return {
    status,
    headers: type ? { "content-type": type } : {},
    body: (async function* () { yield Buffer.from(body); })(),
    close: () => {},
  };
}

function fixtureImporter(entries: Record<string, string>) {
  const calls: string[] = [];
  const run = createJobImporter(() => async (url, options) => {
    calls.push(url);
    const name = entries[url];
    if (!name) throw new ImportError("unavailable");
    assert.equal(options?.accept, name.endsWith(".json") ? "json" : undefined);
    return { url: new URL(url), body: fixture(name) };
  });
  return { run, calls };
}

test("extracts the matching JSON-LD posting and sanitizes a full description", async () => {
  const url = "https://careers.fictional-studio.com/careers/designer";
  const { run } = fixtureImporter({ [url]: "structured.html" });
  const { details, inferred, platform } = await run(url);
  assert.equal(platform, "Job posting");
  assert.deepEqual(details, {
    company: "Fictional Studio", jobId: "AF-202", position: "Senior Product Designer", level: "Senior",
    description: "Design for the & beyond team.\n• Lead research.\n• Build prototypes.\n\nVisa sponsorship is not available.",
    location: "Chicago, IL, US", arrangement: "Remote", employment: "Full-time",
    salaryMin: "125000", salaryMax: "170000", salaryCurrency: "USD", compensation: "Annual", sponsorship: "Unavailable",
  });
  assert.deepEqual(inferred, { level: "From the position title", sponsorship: "From the job description" });
});

test("reads public Workday HTML and labels requisition and pay inferred from the page", async () => {
  const url = "https://fictional.wd5.myworkdayjobs.com/en-US/Careers/job/Denver/Engineer_R-4711";
  const { run, calls } = fixtureImporter({ [url]: "workday.html" });
  const { details, inferred, platform } = await run(url);
  assert.equal(platform, "Workday");
  assert.deepEqual(calls, [url]);
  assert.equal(details.jobId, "R-4711");
  assert.equal(details.location, "Denver, Colorado");
  assert.equal(details.employment, "Full-time");
  assert.equal(details.arrangement, "Hybrid");
  assert.equal(details.salaryMin, "55");
  assert.equal(details.compensation, "Hourly");
  assert.equal(details.company, undefined);
  assert.equal(inferred.jobId, "From the Workday posting URL");
  assert.equal(inferred.salaryMax, "From the job description");
});

test("uses a specific Greenhouse API posting and decodes escaped descriptions", async () => {
  const url = "https://job-boards.greenhouse.io/fictional/jobs/771";
  const endpoint = "https://boards-api.greenhouse.io/v1/boards/fictional/jobs/771?pay_transparency=true";
  const { run, calls } = fixtureImporter({ [url]: "greenhouse-public.html", [endpoint]: "greenhouse.json" });
  const { details } = await run(url);
  assert.deepEqual(calls, [url, endpoint]);
  assert.equal(details.company, "Fictional Greenhouse Employer");
  assert.equal(details.jobId, "GH-771");
  assert.equal(details.salaryMax, "145000");
  assert.equal(details.description, "Build distributed systems.\nWork arrangement: Hybrid");
  assert.equal(details.arrangement, "Hybrid");
});

test("uses the EU Lever API and combines the posting body, lists, salary note and closing", async () => {
  const path = "/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const url = `https://jobs.eu.lever.co${path}`;
  const endpoint = `https://api.eu.lever.co/v0/postings${path}`;
  const { run, calls } = fixtureImporter({ [url]: "lever.html", [endpoint]: "lever.json" });
  const { details } = await run(url);
  assert.deepEqual(calls, [url, endpoint]);
  assert.equal(details.company, "Fictional Research");
  assert.equal(details.location, "Toronto, ON · Ottawa, ON");
  assert.equal(details.arrangement, "Remote");
  assert.equal(details.employment, "Contract");
  assert.equal(details.salaryMin, "51.5");
  assert.equal(details.salaryCurrency, "CAD");
  assert.deepEqual(details.description?.split("\n\n"), [
    "Research how people find jobs.", "Responsibilities\n• Interview participants.\n• Share findings.",
    "Base pay for this contract.", "Apply through the posting.",
  ]);
});

test("falls back to semantic HTML and leaves unsupported values blank", async () => {
  const url = "https://careers.fictional-studio.com/careers/html";
  const { run } = fixtureImporter({ [url]: "html.html" });
  const { details } = await run(url);
  assert.equal(details.company, "Fictional HTML");
  assert.equal(details.level, "Entry");
  assert.equal(details.arrangement, "On-site");
  assert.equal(details.employment, "Part-time");
  assert.equal(details.compensation, undefined);
  assert.equal(details.sponsorship, undefined);
});

test("does not choose between ambiguous postings, pay ranges or conflicting sponsorship statements", () => {
  const url = new URL("https://careers.fictional-studio.com/jobs");
  const html = '<script type="application/ld+json">[{"@type":"JobPosting","title":"One"},{"@type":"JobPosting","title":"Two"}]</script>';
  assert.deepEqual(parsePostingPage(html, url, "Job posting"), {});
  const { details } = completePosting({ description: "Visa sponsorship is provided. Visa sponsorship is not available. USD 20–30 hourly. USD 40–50 hourly." }, "Job posting", url);
  assert.equal(details.salaryMin, undefined);
  assert.equal(details.sponsorship, undefined);
  assert.equal(parseLever({ text: "Role", salaryRange: { min: 100, max: 200, interval: "month" } }).salaryMin, undefined);
  assert.equal(parseGreenhouse({ title: "Role", pay_input_ranges: [{ min_cents: 1000 }, { min_cents: 2000 }] }).salaryMin, undefined);
  assert.equal(platformEndpoint(new URL("https://jobs.lever.co.other-company.com/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee")), undefined);
});

test("does not continue to the provider API when the posting presents an access challenge", async () => {
  const url = "https://job-boards.greenhouse.io/fictional/jobs/771";
  const { run, calls } = fixtureImporter({ [url]: "challenge.html" });
  await assert.rejects(run(url), { code: "restricted" });
  assert.deepEqual(calls, [url]);
});

test("extracts details from copied postings with inline and standalone labels", () => {
  const { details, inferred } = parsePastedJobDescription(fixture("pasted-posting.txt"));
  assert.deepEqual({ ...details, description: undefined }, {
    company: "Fictional River Labs", position: "Senior Software Engineer", jobId: "FICTIONAL-8248",
    level: "Senior", location: "Chicago, IL, US", employment: "Full-time", arrangement: "Hybrid",
    salaryMin: "120000", salaryMax: "155000", salaryCurrency: "USD", compensation: "Annual",
    sponsorship: "Unavailable", description: undefined,
  });
  assert.equal(details.description, fixture("pasted-posting.txt").trim());
  assert.equal(inferred.position, "From the pasted job description");
  assert.equal(inferred.level, "From the position title");
  assert.equal(inferred.salaryMax, "From the pasted job description");
});

test("keeps ambiguous or unstated identifiers, employers, and work arrangements blank", () => {
  const { details, inferred } = parsePastedJobDescription([
    "Help engineers manage their projects.", "Business Unit: Investments",
    "Location: Chicago, IL", "Location: Denver, CO",
    "Job Title: Software Engineer", "Job Title: Product Engineer",
    "Work Model: Remote", "Work Model: Hybrid", "Visa sponsorship: Yes", "Visa sponsorship: No",
  ].join("\n"));
  assert.deepEqual(Object.keys(details), ["description"]);
  assert.deepEqual(inferred, {});
});

test("reads an unlabeled title below a category and a requisition ID without a colon", () => {
  const posting = [
    "Technology, Digital and Data",
    "Lead Product Owner",
    "Location Springfield, Illinois",
    "Date Posted Wednesday, December 16, 2026",
    "Apply By Wednesday, January 6, 2027",
    "Contract Type Full time",
    "Job Type Regular",
    "Requisition ID R0000123456",
    "Description",
    "Lead the product team.",
  ].join("\n");
  const { details, inferred } = parsePastedJobDescription(posting);
  assert.equal(details.position, "Lead Product Owner");
  assert.equal(details.jobId, "R0000123456");
  assert.equal(inferred.position, "From the pasted job description");
  assert.equal(inferred.jobId, "From the pasted job description");

  const conflicting = parsePastedJobDescription(posting + "\nRequisition ID: R0000654321");
  assert.equal(conflicting.details.jobId, undefined);
});

test("Capital One Workday receives HTML negotiation and returns the posting's JSON-LD", async () => {
  const url = "https://capitalone.wd12.myworkdayjobs.com/en-US/Capital_One/job/McLean-VA/Principal-Auditor---Global-Finance-Team_R1007818-1?utm_source=fixture";
  const requests: [string, string][] = [];
  const fetcher = createPublicFetcher({
    resolve: async () => ["93.184.216.34"],
    request: async (target, _address, _signal, accept) => {
      requests.push([target.href, accept]);
      if (target.pathname === "/robots.txt") return response(200, "text/plain", "User-agent: *\nAllow: /en-US/\n");
      // The UAT site sends a bootstrap JSON response when JSON is advertised on the posting request.
      if (accept.includes("application/json")) {
        return response(200, "application/json", '{"widget":{},"url":"/career","externalSpa":true}');
      }
      return response(200, "text/html", fixture("workday-capital-one.html"));
    },
  });
  const result = await createJobImporter(fetcher)(url);
  assert.equal(result.platform, "Workday");
  assert.equal(result.url, url);
  assert.equal(result.details.position, "Principal Auditor - Global Finance Team");
  assert.equal(result.details.jobId, "R1007818");
  assert.match(result.details.description ?? "", /^Fixture responsibilities for the Global Finance Team\./);
  assert.equal(result.details.sponsorship, "Unavailable");
  assert.equal(result.details.salaryMin, "109900");
  assert.equal(result.details.salaryMax, "150500");
  assert.equal(result.details.salaryCurrency, "USD");
  assert.equal(result.details.compensation, "Annual");
  assert.equal(result.inferred.salaryMin, "Across the locations listed in the job description");
  assert.deepEqual(requests, [
    ["https://capitalone.wd12.myworkdayjobs.com/robots.txt", "text/plain"],
    [url, "text/html, application/xhtml+xml"],
  ]);
});

test("does not combine location ranges with conflicting currencies or pay periods", () => {
  for (const second of [
    "Toronto, ON: $110,000 - $160,000",
    "New York, NY: $80 - $100 per hour",
    "New York, NY: $8,000 - $10,000 per month",
  ]) {
    const { details, salaryNeedsReview } = parsePastedJobDescription([
      "Annual salary by location:",
      "McLean, VA: $120,800 - $137,900",
      second,
    ].join("\n"));
    assert.equal(details.salaryMin, undefined, second);
    assert.equal(details.salaryMax, undefined, second);
    assert.equal(salaryNeedsReview, true, second);
  }
});

test("aggregates every location when names or region abbreviations contain periods", () => {
  const lines = [
    "Annual base pay by location:",
    "McLean, VA: $120,000 - $140,000",
    "St. Louis, MO: $90,000 - $110,000",
    "Washington, D.C.: $100,000 - $145,000",
    "New York, NY: $130,000 - $150,000",
  ];
  for (const separator of ["\n", " "]) {
    const { details, inferred, salaryNeedsReview } = parsePastedJobDescription(lines.join(separator));
    assert.equal(details.salaryMin, "90000");
    assert.equal(details.salaryMax, "150000");
    assert.equal(details.salaryCurrency, "USD");
    assert.equal(details.compensation, "Annual");
    assert.equal(inferred.salaryMin, "Across the locations listed in the job description");
    assert.equal(salaryNeedsReview, undefined);
  }
});

test("flags ambiguous location tables and never returns the ranges parsed before an invalid row", () => {
  const opening = "Annual base pay by location:\nMcLean, VA: $120,000 - $140,000\n";
  const closing = "\nNew York, NY: $130,000 - $150,000";
  const cases = [
    opening + "St. Louis, MO: starting at $90,000" + closing,
    opening + "London: £90,000 - £110,000",
    "Annual base pay by location:\nLondon: £90,000 - £110,000" + closing,
    opening + "See different terms for the following position." + closing,
    opening + "Annual base pay by location:" + closing,
    "Annual base pay by location:\nMcLean, VA: $120,000 - $140,000 for Auditor\nSt. Louis, MO: $90,000 - $110,000 for Coordinator",
    opening + "More job details. ".repeat(4_000) + closing,
    "USD 120,000 - 140,000 CAD per year",
    "McLean, VA: $120,000 - $140,000 per year\nSt. Louis, MO: $90,000 - $110,000",
  ];
  for (const posting of cases) {
    const { details, salaryNeedsReview } = parsePastedJobDescription(posting);
    assert.equal(details.salaryMin, undefined, posting);
    assert.equal(details.salaryMax, undefined, posting);
    assert.equal(salaryNeedsReview, true, posting);
  }
});

test("carries the salary review flag through the URL importer", async () => {
  const url = "https://careers.fictional-studio.com/jobs/auditor";
  const run = createJobImporter(() => async () => ({
    url: new URL(url),
    body: `<h1>Auditor</h1><div class="job-description">Annual salary by location:
      <p>McLean, VA: $120,000 - $140,000</p><p>St. Louis, MO: starting at $90,000</p></div>`,
  }));
  const result = await run(url);
  assert.equal(result.details.position, "Auditor");
  assert.equal(result.details.salaryMin, undefined);
  assert.equal(result.salaryNeedsReview, true);
});

test("uses the posted location ranges and excludes a separate bonus section", () => {
  const { details } = parsePastedJobDescription([
    "Annual base pay by location:",
    "McLean, VA: $120,800 - $137,900",
    "Plano, TX: $109,900 - $125,400",
    "Bonus targets are separate.",
    "McLean, VA: $1,000 - $2,000",
    "The employer will not sponsor a candidate for work authorization.",
    "Visa sponsorship is available.",
  ].join("\n"));
  assert.equal(details.salaryMin, "109900");
  assert.equal(details.salaryMax, "137900");
  assert.equal(details.sponsorship, undefined);
});

test("normalizes only recognized Lever apply URLs and fetches the region's JSON API", async () => {
  const path = "/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const posting = `https://jobs.eu.lever.co${path}?source=fixture`;
  const apply = `https://jobs.eu.lever.co${path}/apply/?source=fixture#application`;
  const api = `https://api.eu.lever.co/v0/postings${path}`;
  const requests: [string, string][] = [];
  const fetcher = createPublicFetcher({
    resolve: async () => ["93.184.216.34"],
    request: async (url, _address, _signal, accept) => {
      requests.push([url.href, accept]);
      if (url.pathname === "/robots.txt") return response(404);
      if (url.href === posting) return response(200, "text/html", fixture("lever.html"));
      assert.equal(url.href, api);
      return response(200, "application/json", fixture("lever.json"));
    },
  });

  const result = await createJobImporter(fetcher)(apply);
  assert.equal(result.url, posting);
  assert.equal(result.details.salaryCurrency, "CAD");
  assert.deepEqual(requests, [
    ["https://jobs.eu.lever.co/robots.txt", "text/plain"],
    [posting, "text/html, application/xhtml+xml"],
    ["https://api.eu.lever.co/robots.txt", "text/plain"],
    [api, "application/json"],
  ]);
  const lookalike = "https://jobs.lever.co.fictional-careers.com" + path + "/apply";
  const untouched = fixtureImporter({ [lookalike]: "lever.html" });
  assert.equal((await untouched.run(lookalike)).url, lookalike);
  assert.deepEqual(untouched.calls, [lookalike]);
});

test("Lever limits optional enrichment and returns HTML if that budget expires", async () => {
  const path = "/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const posting = "https://jobs.lever.co" + path;
  const api = "https://api.lever.co/v0/postings" + path;
  const run = createJobImporter(() => async (url, options) => {
    if (url === posting) return { url: new URL(url), body: fixture("lever.html") };
    assert.equal(url, api);
    assert.equal(options?.timeoutMs, 1_500);
    throw new ImportError("timeout");
  });
  const result = await run(posting);
  assert.equal(result.details.company, "Fictional Research");
  assert.equal(result.details.description, "Research how people find jobs.");
});

test("Lever gives a required API call the remaining overall budget", async () => {
  const posting = "https://jobs.lever.co/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const run = createJobImporter(() => async (url, options) => {
    if (url === posting) return { url: new URL(url), body: "<html><head><title>Careers</title></head></html>" };
    assert.equal(options?.accept, "json");
    assert.equal(options.timeoutMs, undefined);
    throw new ImportError("timeout");
  });
  await assert.rejects(run(posting), { code: "timeout" });
});

test("stops at the robots check when a recruiting site denies access", async () => {
  const cases = [
    ["https://www.linkedin.com/jobs/search-results/?currentJobId=123", response(200, "text/plain", "User-agent: *\nDisallow: /\n")],
    ["https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/123", response(403)],
    ["https://jobs.lever.co/fictional/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee/apply", response(403)],
  ] as const;

  for (const [posting, robots] of cases) {
    const requests: string[] = [];
    const importer = createJobImporter(createPublicFetcher({
      resolve: async () => ["93.184.216.34"],
      request: async (url) => {
        requests.push(url.href);
        return robots;
      },
    }));
    await assert.rejects(importer(posting), { code: "restricted" });
    assert.deepEqual(requests, [new URL("/robots.txt", posting).href]);
  }
});
