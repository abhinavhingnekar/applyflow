# ApplyFlow

ApplyFlow is a browser-local job application tracker built with Next.js App Router, TypeScript, Tailwind CSS, and Lucide React.

## Local setup

Install Node.js 20.9 or later and npm, then run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The workspace starts with fictional applications. No environment variables, authentication, or external backend services are required.

## Milestone features

- Dashboard with summary cards, recent applications, and upcoming follow-ups.
- Searchable application table with status and work arrangement filters and date, company, and position sorting.
- Add, edit, and delete applications. The form warns about matching company and job ID combinations, or matching company and position when either record lacks a job ID. You can confirm and save intentional duplicates.
- Resume version labels with counts of associated applications, and a follow-up view with due and upcoming dates.
- System, light, and dark appearance settings.

Applications and appearance preferences are saved in browser local storage for the current site and browser profile. Clearing site data restores the fictional starter workspace on the next visit. Use fictional values in the contact fields. The Resume Library tracks version labels only.

## Job import

Open **Add application → Import from URL**, enter a public HTTPS posting URL, and select **Fetch Job Details**. The dashboard’s **Quick Job Import** opens the same review flow. Review the extracted fields, complete any required details, and save. Imported applications start as **Saved** with no application date unless you supply one. The form labels values inferred from the posting title, description, or URL. It leaves unavailable fields blank or **Unknown**. Resume, referral, recruiter, and follow-up information stays user-controlled, and the existing duplicate warning applies.

If a posting cannot be read, select **Paste description instead** or use the paste field shown after an error. Select **Open job posting** to copy the description from the original page, then paste it into ApplyFlow and review the draft. The browser fills fields it can identify in the copied text and labels those values for review. This also works for Oracle Cloud recruiting sites that restrict automated requests. **Add manually** preserves the original manual workflow.

### Supported public sources

| Source | Import method |
| --- | --- |
| Greenhouse | Hosted posting pages and the documented [Job Board API](https://docs.greenhouse.io/job-board) for supported job URLs. |
| Lever | Hosted Global and EU posting pages and the documented [Postings API](https://github.com/lever/postings-api). Recognized hosted `/apply` URLs are imported from the corresponding public posting. |
| Workday | Public HTML and JobPosting metadata on hosted MyWorkdayJobs or MyWorkdaySite URLs, requested with an HTML Accept header. |
| Other employer sites | [JobPosting JSON-LD](https://developers.google.com/search/docs/appearance/structured-data/job-posting) and recognizable job-specific HTML or microdata. |
| LinkedIn and restricted Oracle Cloud recruiting sites | Paste the job description or use a public employer posting that permits automated access. |

### Known limitations and access rules

Use the public posting page rather than an application form, search results page, or private link. Workday tenant formats vary. Pages that only render job details in JavaScript may require the paste fallback. The importer makes ordinary server-side HTTPS requests and respects robots.txt, login requirements, and anti-bot responses.

The import route verifies public DNS addresses for every connection and redirect. It has an eight-second outbound deadline, three redirect hops per request, a 1.5 MB page/API response cap, and a 500 KB robots.txt cap. The local rate limiter allows up to 12 imports per minute and 3 in flight per server process. Deployments with multiple instances need a shared limiter for deployment-wide limits.

Optional Lever API requests get up to 1.5 seconds when the public page already contains usable details. If the API takes longer, ApplyFlow returns the page details. Required API requests use the time remaining in the overall deadline. Restricted sites, closed postings, upstream rate limits, and unreadable responses show different messages. Server diagnostics record the stage, elapsed time, redirect count, upstream status, and content type category when available. They omit URLs, addresses, query strings, headers, and posting content.

Descriptions are stored as plain text, up to 60,000 characters. A clearly labeled location-based pay table can populate the lowest minimum and highest maximum when ApplyFlow can read all rows as ranges for the same role, currency, and pay period. Location names such as St. Louis and region abbreviations such as D.C. are supported. When a range is incomplete or ambiguous, ApplyFlow leaves the bounds blank and flags the compensation section for review. Separate bonus and incentive ranges are excluded. Imported records are saved only when you submit the review form.

### Sprint 1B UAT

| Scenario | Status |
| --- | --- |
| Public job URL retrieval | User UAT complete. |
| Lever timeout handling | User UAT complete. |
| Application persistence after reload | User UAT complete. |
| Paste-based extraction | User UAT complete. |
| Duplicate application detection | User UAT complete. |
| Sponsorship extraction | Implemented and covered by the Capital One regression test. User retest pending. |

For the sponsorship retest, import the Capital One **Principal Auditor - Global Finance Team** posting (requisition **R1007818**). The expected sponsorship value is **Unavailable**. The same fixture checks an annual salary range of **109,900–150,500 USD** across the listed locations.

## Validation

```sh
npm test
npm run lint
npm run typecheck
npm run build
```

The automated tests use deterministic HTML, JSON, and network fixtures. They run without external job sites.

After a successful build, run `npm start` to serve the production build locally.
