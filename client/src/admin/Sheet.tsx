import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Runs an admin request; resolves true on success. Handles busy state, errors and token expiry. */
export type Act = (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;

/** In-page bottom sheet used for every confirm step (never window.confirm). */
export function Sheet({
  title,
  children,
  onClose,
  busy,
  top,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  /** Pin to the top of the screen (for sheets with a text field, so the keyboard can't cover them). */
  top?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  return createPortal(
    <div className={`adm-backdrop${top ? ' adm-backdrop-top' : ''}`} onClick={() => !busy && onClose()}>
      <div className="adm-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 className="adm-sheet-title">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Standard confirm: one main action button and a "Back" button. */
export function Confirm({
  title,
  body,
  action,
  tone = 'btn',
  busy,
  onConfirm,
  onClose,
}: {
  title: string;
  body?: ReactNode;
  action: string;
  tone?: 'btn' | 'btn btn-gold';
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose} busy={busy}>
      {body && <p className="adm-sheet-body">{body}</p>}
      <div className="adm-sheet-actions">
        <button className={tone} disabled={busy} onClick={onConfirm} autoFocus>
          {busy ? 'Working…' : action}
        </button>
        <button className="btn btn-quiet" disabled={busy} onClick={onClose}>
          Back
        </button>
      </div>
    </Sheet>
  );
}
