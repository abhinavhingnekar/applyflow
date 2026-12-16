"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, Plus, Trash2, X } from "lucide-react";
import { Modal } from "@/components/modal";
import { ApplicationForm } from "./application-form";
import { blankApplication, type Application } from "./model";
import { removeApplication, useSeedApplications } from "./store";

const ActionsContext = createContext<{
  edit: (application?: Application) => void;
  importFromUrl: (url: string) => void;
  remove: (application: Application) => void;
} | null>(null);

export function useApplicationActions() {
  const actions = useContext(ActionsContext);
  if (!actions) throw new Error("Application actions require the workspace provider.");
  return actions;
}

export function AddApplicationButton() {
  const { edit } = useApplicationActions();
  return <button className="button primary" type="button" onClick={() => edit()}><Plus size={18} /> Add application</button>;
}

export function ApplicationActions({ children }: { children: ReactNode }) {
  useSeedApplications();
  const [form, setForm] = useState<{ draft: Application; importUrl?: string } | null>(null);
  const [deleting, setDeleting] = useState<Application | null>(null);
  const [deleteError, setDeleteError] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <ActionsContext value={{
      edit: (application) => { setNotice(""); setForm({ draft: application ?? blankApplication() }); },
      importFromUrl: (url) => { setNotice(""); setForm({ draft: blankApplication(), importUrl: url }); },
      remove: (application) => { setNotice(""); setDeleteError(false); setDeleting(application); },
    }}>
      {children}
      {form && <ApplicationForm initial={form.draft} importUrl={form.importUrl} onClose={() => setForm(null)} onSave={(editing) => {
        setForm(null);
        setNotice(editing ? "Application updated." : "Application added.");
      }} />}
      {deleting && (
        <Modal title="Delete application?" description={`Remove ${deleting.position} at ${deleting.company} from your tracker.`}
          onClose={() => setDeleting(null)} compact alert>
          <div className="modal-footer">
            {deleteError && <p className="form-error" role="alert">The browser could not delete this application. Check your storage settings and try again.</p>}
            <div className="modal-actions">
              <button className="button secondary" type="button" onClick={() => setDeleting(null)}>Cancel</button>
              <button className="button danger" type="button" onClick={() => {
                if (!removeApplication(deleting.id)) { setDeleteError(true); return; }
                setDeleting(null);
                setNotice("Application deleted.");
              }}><Trash2 size={16} /> Delete application</button>
            </div>
          </div>
        </Modal>
      )}
      <div className="toast-region" role="status">
        {notice && <div className="toast"><CheckCircle2 size={18} /> {notice}
          <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={16} /></button>
        </div>}
      </div>
    </ActionsContext>
  );
}
