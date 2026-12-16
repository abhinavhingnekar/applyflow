"use client";

import { useState } from "react";
import { ArrowDownUp, Search, SlidersHorizontal, X } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { AddApplicationButton } from "./actions";
import { ApplicationTable } from "./application-table";
import { arrangements, newestFirst, statuses } from "./model";
import { useApplications } from "./store";

export function ApplicationsView() {
  const applications = useApplications();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [arrangement, setArrangement] = useState("");
  const [sort, setSort] = useState("newest");
  const search = query.trim().toLowerCase();
  const filtered = Boolean(search || status || arrangement);
  const results = applications.filter((application) => (
    (!status || application.status === status)
    && (!arrangement || application.arrangement === arrangement)
    && [application.company, application.position, application.location, application.jobId, application.resume]
      .some((value) => value.toLowerCase().includes(search))
  )).sort((a, b) => {
    if (sort === "oldest") return newestFirst(b, a);
    if (sort === "company") return a.company.localeCompare(b.company) || newestFirst(a, b);
    if (sort === "position") return a.position.localeCompare(b.position) || newestFirst(a, b);
    return newestFirst(a, b);
  });

  return (
    <>
      <PageHeading title="My Applications" description="Search, organize, and update the roles you’re tracking." actions={<AddApplicationButton />} />
      <section className="panel" aria-label="Application management">
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={18} />
            <span className="sr-only">Search applications</span>
            <input type="search" placeholder="Search applications…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="table-filters">
            <label className="filter-field">
              <SlidersHorizontal size={16} /><span className="sr-only">Filter by status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                {statuses.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <span className="sr-only">Filter by work arrangement</span>
              <select value={arrangement} onChange={(event) => setArrangement(event.target.value)}>
                <option value="">All arrangements</option>
                {arrangements.map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="filter-field">
              <ArrowDownUp size={16} /><span className="sr-only">Sort applications</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="company">Company A–Z</option>
                <option value="position">Position A–Z</option>
              </select>
            </label>
          </div>
        </div>
        <ApplicationTable applications={results} full filtered={filtered} />
        <div className="table-footer">
          <span role="status">Showing {results.length} of {applications.length} applications</span>
          {filtered && <button type="button" className="text-button" onClick={() => { setQuery(""); setStatus(""); setArrangement(""); }}>
            <X size={14} /> Clear filters
          </button>}
        </div>
      </section>
    </>
  );
}
