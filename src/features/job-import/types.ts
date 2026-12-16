import type { Application } from "../applications/model";

export const jobFields = [
  "company", "jobId", "position", "level", "salaryMin", "salaryMax", "salaryCurrency",
  "compensation", "location", "arrangement", "employment", "sponsorship", "description",
] as const;

export type JobField = typeof jobFields[number];
export type JobDetails = Partial<Pick<Application, JobField>>;
export type ExtractedJob = {
  details: JobDetails;
  inferred: Partial<Record<JobField, string>>;
  salaryNeedsReview?: true;
};
export type ImportedJob = ExtractedJob & {
  url: string;
  platform: "Greenhouse" | "Lever" | "Workday" | "Job posting";
};

export const maxPostingUrlLength = 2_048;
export const maxDescriptionLength = 60_000;
