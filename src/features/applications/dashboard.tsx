"use client";

import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, CalendarDays, CircleCheck, MessagesSquare, Send } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { QuickJobImport } from "@/features/job-import/quick-import";
import { AddApplicationButton } from "./actions";
import { ApplicationTable } from "./application-table";
import { FollowUpList } from "./follow-up-list";
import { followUps, newestFirst } from "./model";
import { useApplications } from "./store";

export function Dashboard() {
  const applications = useApplications();
  const recent = [...applications].sort(newestFirst).slice(0, 5);
  const upcoming = followUps(applications);
  const metrics = [
    { label: "Total applications", value: applications.length, description: "Roles in your tracker", icon: BriefcaseBusiness, tone: "violet" },
    { label: "Awaiting response", value: applications.filter(({ status }) => status === "Applied").length, description: "Applications submitted", icon: Send, tone: "blue" },
    { label: "Interviewing", value: applications.filter(({ status }) => status === "Interviewing").length, description: "Active interview processes", icon: MessagesSquare, tone: "sand" },
    { label: "Offers", value: applications.filter(({ status }) => status === "Offer").length, description: "Offers received", icon: CircleCheck, tone: "green" },
  ];

  return (
    <>
      <PageHeading title="Dashboard" description="A clear view of your applications and what’s coming up next." actions={<AddApplicationButton />} />
      <section className="metrics-grid" aria-label="Application summary">
        {metrics.map(({ label, value, description, icon: Icon, tone }) => (
          <article key={label} className="metric-card">
            <div className="metric-top"><span className={`metric-icon tone-${tone}`}><Icon size={19} strokeWidth={1.9} /></span></div>
            <h2>{label}</h2>
            <strong>{value}</strong>
            <p>{description}</p>
          </article>
        ))}
      </section>
      <QuickJobImport />
      <div className="dashboard-grid">
        <section className="panel recent-panel" aria-labelledby="recent-heading">
          <div className="panel-header">
            <div><h2 id="recent-heading">Recent applications</h2><p>The latest roles in your tracker.</p></div>
          </div>
          <ApplicationTable applications={recent} />
          <div className="panel-footer"><Link href="/applications" className="text-button">View all applications <ArrowRight size={16} /></Link></div>
        </section>
        <section className="panel follow-up-panel" aria-labelledby="follow-up-heading">
          <div className="panel-header">
            <div><h2 id="follow-up-heading">Follow-ups</h2><p>Your next scheduled check-ins.</p></div>
            <CalendarDays size={19} strokeWidth={1.7} className="panel-icon" />
          </div>
          <FollowUpList applications={upcoming.slice(0, 3)} />
          <div className="panel-footer"><Link href="/follow-ups" className="text-button">View follow-ups <ArrowRight size={16} /></Link></div>
        </section>
      </div>
    </>
  );
}
