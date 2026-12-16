import type { Application } from "../applications/model";
import { jobFields, type JobDetails } from "./types";

export function applyImportedDetails(
  current: Application,
  details: JobDetails,
  url: string,
  applicationDateEdited: boolean,
): Application {
  // Reset only job details so a second import cannot leave fields from the previous listing.
  const imported = Object.fromEntries(jobFields.map((field) => [field,
    details[field] ?? (field === "sponsorship" ? "Unknown" : ""),
  ]));
  return {
    ...current,
    ...imported,
    url,
    status: "Saved",
    appliedOn: applicationDateEdited ? current.appliedOn : "",
  };
}
