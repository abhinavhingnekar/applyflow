"use client";

import { FileText } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { resumeVersions } from "./model";
import { useApplications } from "./store";

export function ResumeLibrary() {
  const applications = useApplications();
  const versions = new Map<string, number>(resumeVersions.map((version) => [version, 0]));
  for (const { resume } of applications) {
    const version = resume.trim();
    if (version) versions.set(version, (versions.get(version) ?? 0) + 1);
  }
  return (
    <>
      <PageHeading title="Resume Library" description="Track which resume version you used for each application." />
      <section className="panel" aria-labelledby="versions-heading">
        <div className="panel-header"><div><h2 id="versions-heading">Resume versions</h2><p>Version labels and their application counts.</p></div></div>
        <ul className="resume-list">
          {Array.from(versions, ([version, count]) => (
            <li key={version}><span className="metric-icon tone-violet"><FileText size={19} /></span>
              <div><strong>{version}</strong><p>{count} {count === 1 ? "application" : "applications"}</p></div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
