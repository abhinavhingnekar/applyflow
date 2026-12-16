import { localDate } from "../../lib/dates";

export const statuses = ["Saved", "Applied", "Interviewing", "Offer", "Rejected", "Withdrawn"] as const;
export const arrangements = ["Remote", "Hybrid", "On-site"] as const;
export const levels = ["Intern", "Entry", "Mid-level", "Senior", "Lead", "Manager", "Director", "Executive"] as const;
export const employmentTypes = ["Full-time", "Part-time", "Contract", "Internship", "Temporary"] as const;
export const sponsorshipOptions = ["Unknown", "Available", "Unavailable"] as const;
export const compensationOptions = ["Annual", "Hourly"] as const;
export const resumeVersions = ["Product Design v3", "UX Research v2", "General v1"] as const;

export type Status = typeof statuses[number];
export type Application = {
  id: string;
  company: string;
  jobId: string;
  position: string;
  level: string;
  salaryMin: string;
  salaryMax: string;
  salaryCurrency?: string;
  compensation: "" | typeof compensationOptions[number];
  appliedOn: string;
  addedOn?: string;
  resume: string;
  referral: string;
  url: string;
  description: string;
  status: Status;
  location: string;
  arrangement: string;
  employment: string;
  sponsorship: typeof sponsorshipOptions[number];
  recruiter: string;
  followUpOn: string;
  notes: string;
};

export function blankApplication(): Application {
  return {
    id: "", company: "", jobId: "", position: "", level: "", salaryMin: "", salaryMax: "",
    compensation: "Annual", appliedOn: localDate(), resume: "", referral: "", url: "",
    description: "", status: "Applied", location: "", arrangement: "", employment: "",
    sponsorship: "Unknown", recruiter: "", followUpOn: "", notes: "",
  };
}

const normalize = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

export function findDuplicates(draft: Application, applications: readonly Application[]) {
  const company = normalize(draft.company);
  const jobId = normalize(draft.jobId);
  const position = normalize(draft.position);
  return applications.filter((application) => {
    if (!company || application.id === draft.id || normalize(application.company) !== company) return false;
    const existingJobId = normalize(application.jobId);
    if (jobId && existingJobId) return jobId === existingJobId;
    return Boolean(position && normalize(application.position) === position);
  });
}

export function newestFirst(a: Application, b: Application) {
  return (b.appliedOn || b.addedOn || "").localeCompare(a.appliedOn || a.addedOn || "");
}

export function followUps(applications: readonly Application[]) {
  return applications
    .filter(({ followUpOn, status }) => followUpOn && status !== "Rejected" && status !== "Withdrawn")
    .sort((a, b) => a.followUpOn.localeCompare(b.followUpOn));
}
