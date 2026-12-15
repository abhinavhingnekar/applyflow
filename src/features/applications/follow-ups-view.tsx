"use client";

import { PageHeading } from "@/components/page-heading";
import { localDate } from "@/lib/dates";
import { FollowUpList } from "./follow-up-list";
import { followUps } from "./model";
import { useApplications } from "./store";

export function FollowUpsView() {
  const applications = followUps(useApplications());
  const today = localDate();
  const due = applications.filter(({ followUpOn }) => followUpOn <= today);
  const upcoming = applications.filter(({ followUpOn }) => followUpOn > today);
  return (
    <>
      <PageHeading title="Follow-ups" description="See when to check in and open the related application." />
      {applications.length ? (
        <div className="follow-ups-grid">
          <section className="panel" aria-labelledby="due-heading">
            <div className="panel-header"><h2 id="due-heading">Due today or earlier <span className="heading-count">{due.length}</span></h2></div>
            <FollowUpList applications={due} />
          </section>
          <section className="panel" aria-labelledby="upcoming-heading">
            <div className="panel-header"><h2 id="upcoming-heading">Upcoming <span className="heading-count">{upcoming.length}</span></h2></div>
            <FollowUpList applications={upcoming} />
          </section>
        </div>
      ) : <section className="panel"><FollowUpList applications={[]} /></section>}
    </>
  );
}
