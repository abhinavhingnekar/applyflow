import assert from "node:assert/strict";
import test from "node:test";
import { blankApplication, findDuplicates, newestFirst } from "../src/features/applications/model";
import { applyImportedDetails } from "../src/features/job-import/draft";

test("manual defaults stay intact and imported drafts use Saved with unknown values", () => {
  const manual = blankApplication();
  assert.equal(manual.status, "Applied");
  assert.equal(manual.compensation, "Annual");
  assert.ok(manual.appliedOn);
  const imported = applyImportedDetails(manual, { company: "Fictional Labs", position: "Engineer" }, "https://jobs.fictional-labs.com/engineer", false);
  assert.equal(imported.status, "Saved");
  assert.equal(imported.appliedOn, "");
  assert.equal(imported.compensation, "");
  assert.equal(imported.sponsorship, "Unknown");
  assert.equal(imported.resume, "");
  assert.equal(imported.jobId, "");
});

test("keeps user-entered personal fields, including an explicitly edited application date", () => {
  const personal = {
    resume: "Fictional v2", referral: "Fictional Contact", recruiter: "Fictional Recruiter",
    followUpOn: "2027-01-12", appliedOn: "2026-12-03", notes: "Review on Friday",
  };
  const draft = { ...blankApplication(), ...personal, location: "Old listing", salaryMin: "120000" };
  const imported = applyImportedDetails(draft, { description: "Description copied by the user." }, "", true);
  for (const [key, value] of Object.entries(personal)) assert.equal(imported[key as keyof typeof personal], value, key);
  assert.equal(imported.location, "");
  assert.equal(imported.salaryMin, "");
  assert.equal(imported.description, "Description copied by the user.");
});

test("imported records use existing requisition and title duplicate rules", () => {
  const existing = { ...blankApplication(), id: "existing-1", company: "Fictional Labs", position: "Engineer", jobId: "FA-101" };
  for (const jobId of ["fa-101", ""]) {
    const imported = applyImportedDetails(blankApplication(), { company: " fictional labs ", jobId, position: "ENGINEER" }, "", false);
    assert.deepEqual(findDuplicates(imported, [existing]), [existing]);
    assert.deepEqual(findDuplicates({ ...imported, id: existing.id }, [existing]), []);
  }
});

test("saved imports without application dates sort by when they were added", () => {
  const previous = { ...blankApplication(), appliedOn: "2026-12-10" };
  const imported = { ...blankApplication(), appliedOn: "", addedOn: "2026-12-16", status: "Saved" as const };
  assert.deepEqual([previous, imported].sort(newestFirst), [imported, previous]);
  assert.equal(previous.addedOn, undefined);
});
