"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Check, Plus } from "lucide-react";
import { Modal } from "@/components/modal";
import {
  arrangements, compensationOptions, employmentTypes, findDuplicates, levels,
  resumeVersions, sponsorshipOptions, statuses, type Application,
} from "./model";
import { getApplications, saveApplication, useApplications } from "./store";

type Field = {
  name: Exclude<keyof Application, "id">;
  label: string;
  type?: "date" | "url" | "number" | "textarea";
  options?: readonly string[];
  placeholder?: string;
  required?: boolean;
  wide?: boolean;
};

const sections: { title: string; fields: Field[] }[] = [
  {
    title: "Role details",
    fields: [
      { name: "company", label: "Company name", placeholder: "e.g. Northstar Labs", required: true },
      { name: "position", label: "Position title", placeholder: "e.g. Product Designer", required: true },
      { name: "jobId", label: "Job ID", placeholder: "e.g. AF-101" },
      { name: "level", label: "Role level", options: levels },
      { name: "location", label: "Job location", placeholder: "e.g. Chicago, IL" },
      { name: "arrangement", label: "Work arrangement", options: arrangements },
      { name: "employment", label: "Employment type", options: employmentTypes },
      { name: "sponsorship", label: "Visa sponsorship", options: sponsorshipOptions },
      { name: "url", label: "Job posting URL", type: "url", placeholder: "https://", wide: true },
      { name: "description", label: "Job description", type: "textarea", wide: true },
    ],
  },
  {
    title: "Compensation",
    fields: [
      { name: "compensation", label: "Pay frequency", options: compensationOptions, wide: true },
      { name: "salaryMin", label: "Minimum salary", type: "number" },
      { name: "salaryMax", label: "Maximum salary", type: "number" },
    ],
  },
  {
    title: "Application details",
    fields: [
      { name: "status", label: "Application status", options: statuses },
      { name: "appliedOn", label: "Application date", type: "date", required: true },
      { name: "resume", label: "Resume version", placeholder: "Select or enter a version" },
      { name: "followUpOn", label: "Follow-up date", type: "date" },
      { name: "referral", label: "Referral name" },
      { name: "recruiter", label: "Recruiter name" },
      { name: "notes", label: "Notes", type: "textarea", wide: true },
    ],
  },
];

export function ApplicationForm({ initial, onClose, onSave }: {
  initial: Application;
  onClose: () => void;
  onSave: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [acknowledged, setAcknowledged] = useState("");
  const [error, setError] = useState("");
  const applications = useApplications();
  const duplicates = findDuplicates(draft, applications);
  const duplicateKey = duplicates.map(({ id }) => id).sort().join(",");
  const editing = Boolean(initial.id);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = { ...draft, company: draft.company.trim(), position: draft.position.trim(), jobId: draft.jobId.trim() };
    if (!cleaned.company || !cleaned.position) {
      setError("Enter a company name and position title.");
      return;
    }
    if (draft.salaryMin && draft.salaryMax && Number(draft.salaryMin) > Number(draft.salaryMax)) {
      setError("Maximum salary must be at least the minimum salary.");
      return;
    }
    if (draft.url && !/^https?:\/\//i.test(draft.url)) {
      setError("Enter a job posting URL that begins with https:// or http://.");
      return;
    }
    const current = getApplications();
    if (editing && !current.some(({ id }) => id === initial.id)) {
      setError("This application was removed in another tab. Close this form and add it again.");
      return;
    }
    const matches = findDuplicates(cleaned, current);
    if (matches.length && matches.map(({ id }) => id).sort().join(",") !== acknowledged) {
      setError("Confirm the duplicate warning before saving.");
      return;
    }
    if (!saveApplication({ ...cleaned, id: draft.id || crypto.randomUUID() })) {
      setError("The browser could not save this application. Check your browser storage settings and try again.");
      return;
    }
    onSave(editing);
  }

  return (
    <Modal title={editing ? "Edit application" : "Add application"}
      description={editing ? "Update the details for this opportunity." : "Record a new opportunity in your tracker."}
      onClose={onClose}>
      <form onSubmit={submit} className="application-form">
        <div className="modal-body">
          {sections.map(({ title, fields }) => (
            <fieldset key={title} className="form-section">
              <legend>{title}</legend>
              <div className="form-grid">
                {fields.map(({ name, label, type, options, placeholder, required, wide }) => {
                  const change = (value: string) => {
                    setDraft({ ...draft, [name]: value });
                    setError("");
                    if (name === "company" || name === "jobId" || name === "position") setAcknowledged("");
                  };
                  return (
                    <label key={name} className={wide ? "field field-wide" : "field"}>
                      <span>{label}{required && <span className="required"> *</span>}</span>
                      {options ? (
                        <select value={draft[name]} required={required} onChange={(event) => change(event.target.value)}>
                          {!["status", "sponsorship", "compensation"].includes(name) && <option value="">Select {label.toLowerCase()}</option>}
                          {options.map((option) => <option key={option}>{option}</option>)}
                        </select>
                      ) : type === "textarea" ? (
                        <textarea value={draft[name]} rows={3} onChange={(event) => change(event.target.value)} />
                      ) : (
                        <input type={type ?? "text"} value={draft[name]} placeholder={placeholder} required={required}
                          min={type === "number" ? 0 : undefined} step={type === "number" ? "0.01" : undefined}
                          list={name === "resume" ? "resume-versions" : undefined} onChange={(event) => change(event.target.value)} />
                      )}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <datalist id="resume-versions">
            {resumeVersions.map((version) => <option key={version} value={version} />)}
          </datalist>
        </div>
        <div className="modal-footer">
          {duplicates.length > 0 && (
            <div className="form-warning">
              <div className="flex items-start gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span><strong>Possible duplicate.</strong> {duplicates[0].position} at {duplicates[0].company}
                  {duplicates.length > 1 && ` and ${duplicates.length - 1} other matches`}.</span>
              </div>
              <label><input type="checkbox" checked={acknowledged === duplicateKey}
                onChange={(event) => { setAcknowledged(event.target.checked ? duplicateKey : ""); setError(""); }} /> Save anyway</label>
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button secondary" onClick={onClose}>Cancel</button>
            <button className="button primary" type="submit">{editing ? <Check size={16} /> : <Plus size={16} />}
              {editing ? "Save changes" : "Add application"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
