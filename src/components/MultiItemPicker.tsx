import { useEffect, useMemo, useRef, useState } from "react";
import type { ItemOption } from "./ItemPicker";

const BRANCH_LABEL: Record<ItemOption["branch"], string> = {
  BANDUNG: "Bandung",
  CIMAHI: "Cimahi",
};

interface MultiItemPickerProps {
  selected: ItemOption[];
  onChange: (items: ItemOption[]) => void;
  placeholder?: string;
  inputId?: string;
}

type BranchFilter = "ALL" | "BANDUNG" | "CIMAHI";

const BRANCH_TABS: { key: BranchFilter; label: string }[] = [
  { key: "ALL", label: "Semua" },
  { key: "BANDUNG", label: "Bandung" },
  { key: "CIMAHI", label: "Cimahi" },
];

/** Searchable multi-select item dropdown with checkboxes; displays up to 8 rows
 *  in a scrollable viewport so users can browse or search without crowding the page. */
export function MultiItemPicker({ selected, onChange, placeholder, inputId }: MultiItemPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState<BranchFilter>("ALL");
  const [options, setOptions] = useState<ItemOption[]>([]);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const delay = query.trim() ? 220 : 0;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: query.trim(),
          limit: "50",
        });
        if (branchFilter !== "ALL") {
          params.set("branch", branchFilter);
        }
        const res = await fetch(`/api/items?${params}`, { signal: ctrl.signal });
        if (res.ok && !ctrl.signal.aborted) {
          setOptions(await res.json());
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          // ignore network hiccup
        }
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [open, query, branchFilter]);

  const selectedIds = useMemo(() => new Set(selected.map((i) => i.id)), [selected]);

  // When not searching, pin already-selected items (matching the active branch
  // filter) at the top so the user can immediately see and uncheck them.
  const displayOptions = useMemo(() => {
    if (query.trim()) return options;
    const optionIds = new Set(options.map((o) => o.id));
    const matchingSelected =
      branchFilter === "ALL"
        ? selected
        : selected.filter((s) => s.branch === branchFilter);
    const pinnedOnly = matchingSelected.filter((s) => !optionIds.has(s.id));
    const selectedInOptions = options.filter((o) => selectedIds.has(o.id));
    const rest = options.filter((o) => !selectedIds.has(o.id));
    return [...pinnedOnly, ...selectedInOptions, ...rest];
  }, [options, query, selected, selectedIds, branchFilter]);

  function toggleItem(item: ItemOption) {
    if (selectedIds.has(item.id)) {
      onChange(selected.filter((i) => i.id !== item.id));
    } else {
      onChange([...selected, item]);
    }
  }

  function openDropdown() {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      return next;
    });
  }

  const triggerLabel =
    selected.length === 0
      ? placeholder ?? "Pilih atau cari item..."
      : selected.length === 1
        ? selected[0].name
        : `${selected.length} item dipilih`;

  return (
    <div ref={boxRef} className="relative">
      <div className="relative flex items-center">
        <button
          id={inputId}
          type="button"
          onClick={openDropdown}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={`w-full rounded-xl border border-border/80 bg-surface-subtle/80 px-3 py-1.5 pr-12 text-xs text-left truncate focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all ${
            selected.length === 0 ? "text-muted/70" : "text-foreground font-medium"
          }`}
          title={selected.length > 0 ? selected.map((i) => i.name).join(", ") : undefined}
        >
          {triggerLabel}
        </button>

        {selected.length > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            aria-label="Hapus semua item terpilih"
            className="absolute right-6 top-1/2 -translate-y-1/2 text-muted hover:text-foreground text-xs px-1"
          >
            ✕
          </button>
        )}

        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>

      {open && (
        <div className="absolute z-40 mt-1.5 w-full min-w-[300px] sm:w-[440px] max-w-[calc(100vw-2rem)] rounded-[18px] liquid-glass-popover overflow-hidden">
          <div className="p-2.5 border-b border-border/60 space-y-1.5 bg-surface-subtle/40">
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama atau kode item..."
              className="w-full rounded-xl border border-border/80 bg-surface px-3 py-1.5 text-xs text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent"
            />
            <div className="grid grid-cols-3 gap-1 rounded-full bg-surface-subtle p-0.5 border border-border/60">
              {BRANCH_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setBranchFilter(tab.key)}
                  className={`rounded-full py-1 text-[11px] font-medium transition-colors ${
                    branchFilter === tab.key
                      ? "btn-liquid-primary font-semibold"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between px-0.5 text-[10px] text-muted">
              <span>
                {selected.length > 0 ? `${selected.length} item dipilih` : "Ceklis 1 atau lebih item"}
              </span>
              {selected.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChange([])}
                  className="text-rose-500 hover:underline font-medium"
                >
                  Hapus semua
                </button>
              )}
            </div>
          </div>

          {loading && displayOptions.length === 0 ? (
            <div className="px-3.5 py-4 text-xs text-muted text-center">Memuat item...</div>
          ) : displayOptions.length === 0 ? (
            <div className="px-3.5 py-4 text-xs text-muted text-center">Item tidak ditemukan.</div>
          ) : (
            <ul
              role="listbox"
              aria-multiselectable="true"
              className="max-h-[288px] overflow-y-auto py-1 divide-y divide-border/40"
            >
              {displayOptions.map((opt) => {
                const checked = selectedIds.has(opt.id);
                return (
                  <li key={opt.id} role="option" aria-selected={checked}>
                    <button
                      type="button"
                      onClick={() => toggleItem(opt)}
                      className={`w-full min-h-[38px] text-left px-3 py-2 text-xs hover:bg-surface-hover flex items-start gap-2.5 transition-colors ${
                        checked ? "bg-accent/5" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        readOnly
                        tabIndex={-1}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-border accent-accent shrink-0 pointer-events-none"
                      />
                      <span className="font-medium text-foreground flex-1 min-w-0 whitespace-normal break-words leading-snug">
                        {opt.name}
                      </span>
                      <span className="flex items-center gap-1 shrink-0 pt-0.5">
                        <span className="text-[10px] font-medium text-muted/80 bg-surface-subtle px-1.5 py-0.5 rounded border border-border/40">
                          {BRANCH_LABEL[opt.branch]}
                        </span>
                        <span className="text-[10px] font-mono text-muted bg-surface-subtle px-1.5 py-0.5 rounded border border-border/50">
                          {opt.code}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
