import { blankApplication, type Application } from "./model";
import { localDate } from "@/lib/dates";

export function sampleApplications(): Application[] {
  const sample = (
    id: number, company: string, position: string, status: Application["status"],
    daysAgo: number, location: string, arrangement: string, followUp?: number,
  ): Application => ({
    ...blankApplication(), id: `sample-${id}`, jobId: `AF-${100 + id}`,
    company, position, status, appliedOn: localDate(-daysAgo), location, arrangement,
    followUpOn: followUp === undefined ? "" : localDate(followUp),
    level: position.startsWith("Senior") ? "Senior" : "Mid-level",
    employment: "Full-time",
    resume: position.includes("Research") ? "UX Research v2" : "Product Design v3",
  });

  return [
    sample(1, "Northstar Labs", "Senior Product Designer", "Interviewing", 1, "New York, NY", "Remote", 0),
    sample(2, "Forma Studio", "Product Designer", "Applied", 3, "Austin, TX", "Hybrid", 2),
    sample(3, "Orbit Works", "UX Researcher", "Applied", 4, "Chicago, IL", "Remote", 5),
    sample(4, "Lumen Cloud", "Design Systems Designer", "Offer", 6, "Seattle, WA", "Hybrid"),
    sample(5, "Canopy Digital", "Senior UX Designer", "Rejected", 8, "Boston, MA", "On-site"),
    sample(6, "Morrow Labs", "Product Designer", "Interviewing", 9, "Portland, OR", "Remote"),
    sample(7, "Slate & Field", "UX Researcher", "Saved", 11, "Denver, CO", "Hybrid"),
    sample(8, "Oriel Systems", "Visual Designer", "Applied", 14, "Chicago, IL", "Remote"),
  ];
}
