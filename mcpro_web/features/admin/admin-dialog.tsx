"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function AdminDialog({ title, onClose, busy = false, drawer = false, children }: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  drawer?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={drawer ? "admin-dialog admin-dialog-drawer" : "admin-dialog"}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header className="admin-dialog-header">
        <h2>{title}</h2>
        <button className="button button-ghost" type="button" onClick={onClose} disabled={busy}>Tutup</button>
      </header>
      {children}
    </dialog>
  );
}
