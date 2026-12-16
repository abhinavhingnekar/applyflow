const messages = {
  invalid: "Enter a public HTTPS job posting URL.",
  blocked: "This URL or one of its redirects is not a permitted public destination.",
  timeout: "The job site took too long to respond.",
  cancelled: "The import was cancelled.",
  "too-large": "The job site returned more content than can be imported.",
  unavailable: "The job site could not be reached.",
  "not-found": "This job posting could not be found. It may have closed or moved.",
  "upstream-error": "The job site returned an error. Try again later or paste the description.",
  "upstream-rate-limited": "The job site is limiting requests. Try again later or paste the description.",
  "unexpected-content": "The job site returned a format that ApplyFlow could not read.",
  "robots-unavailable": "ApplyFlow could not verify the job site’s access rules. Try again later or paste the description.",
  restricted: "The job site restricts automated access.",
  "no-details": "No job details could be read from this page.",
};

export type ImportErrorCode = keyof typeof messages;

export class ImportError extends Error {
  constructor(public readonly code: ImportErrorCode, public readonly retryAfter?: number) {
    super(messages[code]);
  }
}
