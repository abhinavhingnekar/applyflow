"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({ title, description, children, onClose, compact, alert }: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  compact?: boolean;
  alert?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className={`modal ${compact ? "modal-compact" : ""}`}
      role={alert ? "alertdialog" : undefined} aria-labelledby="dialog-title"
      aria-describedby={description ? "dialog-description" : undefined}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="modal-header">
        <div>
          <h2 id="dialog-title">{title}</h2>
          {description && <p id="dialog-description">{description}</p>}
        </div>
        <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
      </div>
      {children}
    </dialog>
  );
}
