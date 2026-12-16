"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Link2 } from "lucide-react";
import { useApplicationActions } from "../applications/actions";
import { maxPostingUrlLength } from "./types";

export function QuickJobImport() {
  const [url, setUrl] = useState("");
  const { importFromUrl } = useApplicationActions();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (url.trim()) importFromUrl(url.trim());
  }

  return (
    <section className="panel quick-import" aria-labelledby="quick-import-heading">
      <div className="quick-import-heading">
        <span className="metric-icon tone-violet"><Link2 size={19} /></span>
        <div><h2 id="quick-import-heading">Quick Job Import</h2><p>Paste a public job posting URL to fill in an application.</p></div>
      </div>
      <form className="import-url-form" onSubmit={submit}>
        <label className="field quick-import-input">
          <span className="sr-only">Job posting URL</span>
          <input type="url" value={url} required maxLength={maxPostingUrlLength} spellCheck={false}
            placeholder="https://company.com/careers/job" onChange={(event) => setUrl(event.target.value)} />
        </label>
        <button className="button secondary" type="submit">Import job <ArrowRight size={16} /></button>
      </form>
    </section>
  );
}
