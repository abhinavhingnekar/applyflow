"use client";

import { Asterisk, ArrowUpRight, BriefcaseBusiness, Circle, Hexagon, Orbit, Pencil, Sprout, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/dates";
import { useApplicationActions } from "./actions";
import type { Application, Status } from "./model";

const sampleMarks = {
  "sample-1": { icon: Asterisk, tone: "violet" },
  "sample-2": { icon: Circle, tone: "sand" },
  "sample-3": { icon: Orbit, tone: "blue" },
  "sample-4": { icon: Hexagon, tone: "rose" },
  "sample-5": { icon: Sprout, tone: "green" },
};

export function CompanyMark({ application }: { application: Application }) {
  const mark = sampleMarks[application.id as keyof typeof sampleMarks];
  const initials = application.company.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  return (
    <span className={`company-mark tone-${mark?.tone ?? "neutral"}`} aria-hidden="true">
      {mark ? <mark.icon size={18} strokeWidth={2.2} /> : initials}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status.toLowerCase()}`}><span />{status}</span>;
}

export function ApplicationTable({ applications, full = false, filtered = false }: {
  applications: readonly Application[];
  full?: boolean;
  filtered?: boolean;
}) {
  const { edit, remove } = useApplicationActions();
  if (!applications.length) {
    return (
      <div className="empty-state">
        <span className="empty-icon"><BriefcaseBusiness size={21} /></span>
        <strong>{filtered ? "No matching applications" : "No applications yet"}</strong>
        <p>{filtered ? "Try a different search or clear your filters." : "Add an application to start tracking your search."}</p>
      </div>
    );
  }

  return (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Application table scroll area">
      <table className={full ? "application-table full-table" : "application-table"} aria-label={full ? "Applications" : "Recent applications"}>
        <thead><tr>
          <th scope="col">Company</th>
          <th scope="col">Position</th>
          {full && <th scope="col">Location</th>}
          <th scope="col">Status</th>
          <th scope="col">Date applied</th>
          <th scope="col" className="row-action-heading"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>
          {applications.map((application) => (
            <tr key={application.id}>
              <td><div className="company-cell"><CompanyMark application={application} /><strong>{application.company}</strong></div></td>
              <td>{application.position}{full && application.jobId && <small>{application.jobId}</small>}</td>
              {full && <td>{application.location || "—"}{application.arrangement && <small>{application.arrangement}</small>}</td>}
              <td><StatusBadge status={application.status} /></td>
              <td className="date-cell">{application.appliedOn ? formatDate(application.appliedOn) : "—"}</td>
              <td><div className="row-actions">
                <button type="button" className="icon-button" onClick={() => edit(application)}
                  aria-label={`Edit ${application.position} at ${application.company}`} title="Edit application">
                  {full ? <Pencil size={16} /> : <ArrowUpRight size={17} />}
                </button>
                {full && <button type="button" className="icon-button delete-action" onClick={() => remove(application)}
                  aria-label={`Delete ${application.position} at ${application.company}`} title="Delete application"><Trash2 size={16} /></button>}
              </div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
