'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './primitives';

export function Dialog({
  title,
  triggerLabel,
  children,
  side = 'center',
}: {
  title: string;
  triggerLabel: string;
  children: ReactNode;
  side?: 'center' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <Button onClick={() => setOpen(true)}>{triggerLabel}</Button>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        className={`atemi-dialog fixed inset-y-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-auto rounded-atemi-lg border border-atemi-sand bg-atemi-ivory p-0 text-atemi-charcoal shadow-atemi-overlay ${side === 'right' ? 'right-0 mr-0 h-dvh max-h-full w-full max-w-[26rem] rounded-l-atemi-lg rounded-r-none' : 'left-1/2 -translate-x-1/2'}`}
      >
        <div className="flex items-center justify-between border-b border-atemi-sand px-5 py-4">
          <h2 id={titleId} className="font-atemiDisplay text-lg font-semibold">
            {title}
          </h2>
          <Button variant="quiet" size="sm" onClick={() => dialogRef.current?.close()} aria-label="Fermer">
            <span aria-hidden="true">×</span>
          </Button>
        </div>
        <div className="p-5">{children}</div>
      </dialog>
    </>
  );
}
