import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

export function Sheet({ title, onClose, children, label }: { title: ReactNode; onClose: () => void; children: ReactNode; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current();
    window.addEventListener('keydown', onKey);
    // Ne pas voler le focus d'un champ marqué autoFocus
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === 'string' ? title : undefined)} tabIndex={-1} ref={ref}>
        <div className="sheet__grip" />
        <div className="sheet__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn icon-btn--sm" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmProps {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<unknown> | void;
  onClose: () => void;
  /** Exiger la saisie d'un texte (ex. nom du salon) avant de confirmer */
  typeToConfirm?: string;
}

export function Confirm({ title, message, confirmLabel, tone = 'primary', onConfirm, onClose, typeToConfirm }: ConfirmProps) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const blocked = typeToConfirm != null && typed.trim().toLowerCase() !== typeToConfirm.trim().toLowerCase();
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stack">
        <div className="muted">{message}</div>
        {typeToConfirm != null && (
          <div className="field">
            <label htmlFor="confirm-type">Tapez « {typeToConfirm} » pour confirmer</label>
            <input id="confirm-type" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
        )}
        <div className="stack" style={{ gap: 8, marginTop: 6 }}>
          <button
            type="button"
            className={`btn btn--block ${tone === 'danger' ? 'btn--danger-solid' : 'btn--primary'}`}
            disabled={busy || blocked}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? <span className="spinner spinner--inline" /> : confirmLabel}
          </button>
          <button type="button" className="btn btn--quiet btn--block" onClick={onClose} disabled={busy}>
            Annuler
          </button>
        </div>
      </div>
    </Sheet>
  );
}
