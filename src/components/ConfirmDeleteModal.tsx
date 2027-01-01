import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmText: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title,
  description,
  confirmText,
  confirmLabel = "Hapus Permanen",
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [typed, setTyped] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setTyped("");
      inputRef.current?.focus();
    }, 0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  const matches = typed === confirmText;

  return createPortal(
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-md p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className="w-full max-w-md rounded-[26px] liquid-glass-modal p-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-[14px] bg-rose-500/14 text-rose-600 dark:text-rose-400 border border-rose-500/25 grid place-items-center shrink-0">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold tracking-[-0.02em] text-foreground">{title}</h2>
            <div className="text-xs text-muted mt-1 leading-relaxed">{description}</div>
          </div>
        </div>

        <div className="pt-1">
          <label htmlFor="confirm-delete-input" className="block text-xs font-medium text-foreground mb-1.5">
            Ketik{" "}
            <span className="font-mono font-bold text-rose-600 dark:text-rose-400 bg-rose-500/12 px-2 py-0.5 rounded-full">
              {confirmText}
            </span>{" "}
            untuk konfirmasi
          </label>
          <input
            id="confirm-delete-input"
            ref={inputRef}
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-xl border border-border/80 bg-surface-subtle px-3.5 py-2 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 transition-all"
            placeholder={confirmText}
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2 border-t border-border/60">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full liquid-glass-pill px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-hover transition-all disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!matches || busy}
            className="rounded-full bg-rose-600 text-white px-4 py-2 text-xs font-semibold hover:bg-rose-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
          >
            {busy ? "Menghapus..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
