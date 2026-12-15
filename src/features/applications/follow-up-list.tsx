"use client";

import { ArrowUpRight, CalendarDays } from "lucide-react";
import { formatDate, localDate } from "@/lib/dates";
import { useApplicationActions } from "./actions";
import type { Application } from "./model";

export function FollowUpList({ applications }: { applications: readonly Application[] }) {
  const { edit } = useApplicationActions();
  const today = localDate();
  if (!applications.length) {
    return <div className="empty-state compact-empty"><span className="empty-icon"><CalendarDays size={20} /></span>
      <strong>No follow-ups scheduled</strong><p>Set a follow-up date on an application to see it here.</p></div>;
  }

  return (
    <ul className="follow-up-list">
      {applications.map((application) => {
        const date = application.followUpOn;
        const when = date < today ? "Overdue" : date === today ? "Today" : formatDate(date, { month: "short", day: "numeric" });
        return (
          <li key={application.id}>
            <button type="button" className="follow-up-row" onClick={() => edit(application)}>
              <span className={`calendar-tile ${date <= today ? "calendar-due" : ""}`} aria-hidden="true">
                <span>{formatDate(date, { month: "short" })}</span><strong>{Number(date.slice(-2))}</strong>
              </span>
              <span className="follow-up-info"><strong>{application.company}</strong><span>{application.position}</span>
                <span className={date <= today ? "follow-up-due" : ""}>{when}</span></span>
              <ArrowUpRight size={16} className="follow-up-arrow" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
