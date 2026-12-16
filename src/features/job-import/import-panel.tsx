"use client";

import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight, Download, FileText } from "lucide-react";
import { parsePastedJobDescription } from "./description-details";
import { maxDescriptionLength, maxPostingUrlLength, type ExtractedJob, type ImportedJob } from "./types";

export type ImportReview = ExtractedJob & { url: string; platform?: ImportedJob["platform"] };

function browserPostingUrl(input: string) {
  try {
    const url = new URL(input.trim());
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // The paste fallback also works without a URL.
  }
  return "";
}

export function ImportPanel({ initialUrl, onReview, onCancel }: {
  initialUrl: string;
  onReview: (review: ImportReview) => void;
  onCancel: () => void;
}) {
  const [url, setUrl] = useState(initialUrl);
  const [pending, setPending] = useState(Boolean(initialUrl));
  const [error, setError] = useState("");
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const controller = useRef<AbortController | null>(null);
  const postingUrl = pasting ? browserPostingUrl(url) : "";

  async function fetchDetails(posting: string) {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError("");
    setPasting(false);
    try {
      const response = await fetch("/api/job-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: posting.trim() }),
        signal: request.signal,
      });
      const result: ImportedJob | { error: string } = await response.json();
      if (request.signal.aborted) return;
      if (response.ok && "details" in result) {
        onReview(result);
      } else {
        setError("error" in result ? result.error : "Job details could not be imported.");
        setPasting(true);
      }
    } catch {
      if (request.signal.aborted) return;
      setError("Job details could not be imported. Try again or paste the description below.");
      setPasting(true);
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }

  const startImport = useEffectEvent((posting: string) => { void fetchDetails(posting); });

  useEffect(() => {
    // Schedule the dashboard's initial request after the dialog mounts.
    const start = initialUrl ? window.setTimeout(() => startImport(initialUrl), 0) : undefined;
    return () => {
      window.clearTimeout(start);
      controller.current?.abort();
    };
  }, [initialUrl]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchDetails(url);
  }

  function useDescription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pasted.trim()) return;
    onReview({ ...parsePastedJobDescription(pasted), url: postingUrl });
  }

  return (
    <div className="application-form">
      <div className="modal-body import-body">
        <form onSubmit={submit} className="import-url-form">
          <label className="field">
            <span>Job posting URL</span>
            <input type="url" value={url} required maxLength={maxPostingUrlLength} spellCheck={false}
              placeholder="https://company.com/careers/job" onChange={(event) => { setUrl(event.target.value); setError(""); }} disabled={pending} />
          </label>
          <button className="button primary" type="submit" disabled={pending}>
            <Download size={17} /> {pending ? "Fetching…" : "Fetch Job Details"}
          </button>
        </form>
        {pending && <p className="import-caption" role="status">Reading the public posting…</p>}
        {error && <p className="form-error import-caption" role="alert">{error}</p>}
        {pasting ? (
          <form onSubmit={useDescription} className="import-paste">
            {postingUrl && (
              <a className="text-button" href={postingUrl} target="_blank" rel="noreferrer">
                Open job posting <ArrowUpRight size={16} />
              </a>
            )}
            <label className="field"><span>Paste the job description</span>
              <textarea rows={6} value={pasted} required maxLength={maxDescriptionLength} aria-describedby="import-paste-help"
                onChange={(event) => setPasted(event.target.value)} />
              <small id="import-paste-help">Copy the posting’s title, details, and description when available. You can edit the results on the next screen.</small>
            </label>
            <button type="submit" className="button secondary" disabled={!pasted.trim()}>
              Review application <ArrowRight size={16} />
            </button>
          </form>
        ) : !pending && (
          <button type="button" className="text-button import-caption" onClick={() => setPasting(true)}>
            <FileText size={15} /> Paste description instead
          </button>
        )}
      </div>
      <div className="modal-footer">
        <div className="modal-actions"><button className="button secondary" type="button" onClick={onCancel}>Cancel</button></div>
      </div>
    </div>
  );
}
