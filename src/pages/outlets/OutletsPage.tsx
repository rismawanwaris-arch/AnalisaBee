import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { formatNumber, formatRupiah } from "@/lib/format";
import { SortableTable, type Column } from "@/components/SortableTable";
import type { ItemOption } from "@/components/ItemPicker";
import { MultiItemPicker } from "@/components/MultiItemPicker";
import { todayStr, currentMonthRange } from "@/lib/dateDefaults";
import { usePeriod } from "@/context/PeriodContext";

interface OutletRow {
  id: number;
  name: string;
  qty: number;
  subtotal: number;
  labaRugi: number;
  transactionCount: number;
}

interface EmployeeOption {
  id: number;
  name: string;
}

interface ItemFilterOptions {
  itemGroups: string[];
  brands: string[];
}

function startOfWeekStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const makeColumns = (qs: string): Column<OutletRow>[] => [
  {
    key: "name",
    label: "Outlet",
    accessor: (o) => o.name,
    render: (o) => (
      <Link to={`/outlets/${o.id}${qs}`} className="hover:text-accent hover:underline font-medium text-foreground">
        {o.name}
      </Link>
    ),
  },

  {
    key: "qty",
    label: "Qty Terjual",
    align: "right",
    accessor: (o) => o.qty,
    render: (o) => `${formatNumber(o.qty)} pcs`,
    totalRender: (total) => `${formatNumber(total)} pcs`,
  },
  {
    key: "subtotal",
    label: "Total Omzet",
    align: "right",
    accessor: (o) => o.subtotal,
    render: (o) => formatRupiah(o.subtotal),
    totalRender: (total) => formatRupiah(total),
  },
  {
    key: "labaRugi",
    label: "Total Laba",
    align: "right",
    accessor: (o) => o.labaRugi,
    render: (o) => formatRupiah(o.labaRugi),
    totalRender: (total) => formatRupiah(total),
  },
  {
    key: "transactionCount",
    label: "Jumlah Transaksi",
    align: "right",
    accessor: (o) => o.transactionCount,
    render: (o) => `${formatNumber(o.transactionCount)} struk`,
    totalRender: (total) => `${formatNumber(total)} struk`,
  },
];

export function OutletsPage() {
  const { currentPeriod, loaded: periodLoaded } = usePeriod();
  const [outlets, setOutlets] = useState<OutletRow[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [filterOptions, setFilterOptions] = useState<ItemFilterOptions>({ itemGroups: [], brands: [] });
  const [loading, setLoading] = useState(true);

  // Filter state — initialised from current month / period by default
  const [from, setFrom] = useState(() => currentPeriod.from || currentMonthRange().from);
  const [to, setTo] = useState(() => currentPeriod.to || currentMonthRange().to);

  const periodInitialised = useRef(false);
  useEffect(() => {
    if (periodLoaded && !periodInitialised.current) {
      periodInitialised.current = true;
      setFrom(currentPeriod.from);
      setTo(currentPeriod.to);
    }
  }, [periodLoaded, currentPeriod.from, currentPeriod.to]);
  const [outletSearch, setOutletSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState<ItemOption[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [subtotalMin, setSubtotalMin] = useState("");
  const [subtotalMax, setSubtotalMax] = useState("");
  const [itemGroup, setItemGroup] = useState("");
  // Free-text substring search on item name (e.g. "ufone" matches every item
  // whose name contains it, brand curated or not — see getOutletSummary's
  // itemKeyword). `brandInput` is what the field displays and reacts to
  // instantly; `brand` is the debounced value that actually drives the
  // fetch, so typing doesn't refetch on every keystroke.
  const [brandInput, setBrandInput] = useState("");
  const [brand, setBrand] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setBrand(brandInput.trim()), 350);
    return () => clearTimeout(t);
  }, [brandInput]);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/employees", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: EmployeeOption[]) =>
        setEmployees([...list].sort((a, b) => a.name.localeCompare(b.name)))
      )
      .catch(() => {});
    fetch("/api/items/filter-options", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((opts: ItemFilterOptions | null) => {
        if (opts) setFilterOptions(opts);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (!from && !to) params.set("all", "1");
    if (selectedItems.length > 0) {
      params.set("itemIds", selectedItems.map((i) => i.id).join(","));
    }
    if (employeeId) params.set("employeeId", employeeId);
    if (subtotalMin) params.set("subtotalMin", subtotalMin);
    if (subtotalMax) params.set("subtotalMax", subtotalMax);
    if (itemGroup) params.set("itemGroup", itemGroup);
    if (brand) params.set("itemKeyword", brand);

    fetch(`/api/outlets/summary?${params}`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setOutlets(data))
      .catch((err) => {
        if (err.name !== "AbortError") {
          // ignore
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });

    return () => ctrl.abort();
  }, [from, to, selectedItems, employeeId, subtotalMin, subtotalMax, itemGroup, brand]);

  const SHORTCUTS = useMemo(() => [
    { label: "Hari Ini", from: todayStr(), to: todayStr() },
    { label: "Minggu Ini", from: startOfWeekStr(), to: todayStr() },
    { label: "Bulan Ini", from: currentPeriod.from, to: currentPeriod.to },
    { label: "Semua", from: "", to: "" },
  ], [currentPeriod.from, currentPeriod.to]);

  function applyShortcut(s: { label: string; from: string; to: string }) {
    setFrom(s.from);
    setTo(s.to);
  }

  function resetFilters() {
    setFrom(currentPeriod.from);
    setTo(currentPeriod.to);
    setOutletSearch("");
    setSelectedItems([]);
    setEmployeeId("");
    setSubtotalMin("");
    setSubtotalMax("");
    setItemGroup("");
    setBrandInput("");
    setBrand("");
  }

  const filtered = outletSearch.trim()
    ? outlets.filter((o) => o.name.toLowerCase().includes(outletSearch.toLowerCase()))
    : outlets;

  const detailQs = useMemo(() => {
    const p = new URLSearchParams();
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (selectedItems.length > 0) {
      p.set("itemIds", selectedItems.map((i) => i.id).join(","));
      p.set("itemNames", selectedItems.map((i) => i.name).join(", "));
    }
    if (employeeId) p.set("employeeId", employeeId);
    if (itemGroup) p.set("itemGroup", itemGroup);
    if (brand) p.set("itemKeyword", brand);
    const s = p.toString();
    return s ? `?${s}` : "";
  }, [from, to, selectedItems, employeeId, itemGroup, brand]);
  const columns = useMemo(() => makeColumns(detailQs), [detailQs]);

  const hasFilter = outletSearch || selectedItems.length > 0 || employeeId || subtotalMin || subtotalMax
    || itemGroup || brandInput || from !== currentPeriod.from || to !== currentPeriod.to;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-foreground tracking-tight">Performa Penjualan Outlet</h1>
        <p className="text-xs text-muted mt-0.5 leading-relaxed">
          Matriks komparasi performa omzet, profit, dan volume penjualan per cabang outlet.
        </p>
      </div>

      {/* Filter bar */}
      <div className="rounded-xl border border-border/80 bg-surface p-4 shadow-xs space-y-3">
        {/* Row 1: dates + shortcuts */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <label htmlFor="outlets-from" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Tanggal Mulai</label>
            <input
              id="outlets-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <label htmlFor="outlets-to" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Tanggal Selesai</label>
            <input
              id="outlets-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            />
          </div>
          {/* Shortcut buttons */}
          <div className="flex gap-1.5 flex-wrap pb-0.5">
            {SHORTCUTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => applyShortcut(s)}
                className="rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-[11px] font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>
          {/* Reset */}
          {hasFilter && (
            <button
              type="button"
              onClick={resetFilters}
              title="Reset semua filter"
              className="rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-[11px] font-medium text-muted hover:text-rose-500 hover:border-rose-500/30 transition-colors pb-0.5"
            >
              ↺ Reset
            </button>
          )}
        </div>

        {/* Row 2: item, outlet search, employee, amount */}
        <div className="flex flex-wrap gap-3 items-end">
          {/* Outlet search */}
          <div className="flex flex-col gap-1 min-w-0 flex-1" style={{ minWidth: "160px", maxWidth: "220px" }}>
            <label htmlFor="outlets-search" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Cari Outlet</label>
            <input
              id="outlets-search"
              type="text"
              value={outletSearch}
              onChange={(e) => setOutletSearch(e.target.value)}
              placeholder="Nama outlet..."
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            />
          </div>

          {/* Item multi-picker */}
          <div className="flex flex-col gap-1 min-w-0 flex-1" style={{ minWidth: "200px", maxWidth: "300px" }}>
            <label htmlFor="outlets-item-filter" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Filter Item</label>
            <MultiItemPicker
              inputId="outlets-item-filter"
              selected={selectedItems}
              onChange={setSelectedItems}
              placeholder="Pilih atau cari item..."
            />
          </div>

          {/* Kategori (Item.itemGroup) */}
          <div className="flex flex-col gap-1 min-w-0" style={{ minWidth: "150px", maxWidth: "200px" }}>
            <label htmlFor="outlets-item-group" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Kategori</label>
            <select
              id="outlets-item-group"
              value={itemGroup}
              onChange={(e) => setItemGroup(e.target.value)}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            >
              <option value="">Semua kategori</option>
              {filterOptions.itemGroups.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          {/* Merk / kata kunci item — free-text substring match on item name
              (see itemKeyword in getOutletSummary), NOT limited to items that
              already have Item.brand curated. The datalist just surfaces
              known merk as typing hints; any text is accepted. */}
          <div className="flex flex-col gap-1 min-w-0" style={{ minWidth: "170px", maxWidth: "220px" }}>
            <label htmlFor="outlets-brand" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Merk / Kata Kunci Item</label>
            <input
              id="outlets-brand"
              type="text"
              list="outlets-brand-suggestions"
              value={brandInput}
              onChange={(e) => setBrandInput(e.target.value)}
              placeholder="cth: ufone+uime"
              title="Bisa beberapa kata kunci dengan tanda +, contoh: ufone+uime"
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            />
            <datalist id="outlets-brand-suggestions">
              {filterOptions.brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>

          {/* Employee */}
          <div className="flex flex-col gap-1 min-w-0" style={{ minWidth: "160px", maxWidth: "220px" }}>
            <label htmlFor="outlets-employee" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Karyawan</label>
            <select
              id="outlets-employee"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            >
              <option value="">Semua karyawan</option>
              {employees.map((e) => (
                <option key={e.id} value={String(e.id)}>{e.name}</option>
              ))}
            </select>
          </div>

          {/* Amount range */}
          <div className="flex flex-col gap-1 min-w-0">
            <label htmlFor="outlets-omzet-min" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Omzet Min (Rp)</label>
            <input
              id="outlets-omzet-min"
              type="number"
              value={subtotalMin}
              onChange={(e) => setSubtotalMin(e.target.value)}
              placeholder="0"
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all w-32"
            />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <label htmlFor="outlets-omzet-max" className="text-[10px] font-semibold uppercase tracking-wider text-muted">Omzet Max (Rp)</label>
            <input
              id="outlets-omzet-max"
              type="number"
              value={subtotalMax}
              onChange={(e) => setSubtotalMax(e.target.value)}
              placeholder="tak terbatas"
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all w-32"
            />
          </div>
        </div>

        {/* Selected items chip bar */}
        {selectedItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted mr-1">
              Item terpilih ({selectedItems.length}):
            </span>
            {selectedItems.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-1 rounded-md border border-accent/25 bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-foreground"
              >
                <span className="truncate max-w-52" title={`${item.name} (${item.code})`}>
                  {item.name}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedItems((prev) => prev.filter((i) => i.id !== item.id))}
                  aria-label={`Hapus ${item.name}`}
                  className="text-muted hover:text-rose-500 transition-colors ml-0.5"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Active filter summary */}
      {(selectedItems.length > 0 || employeeId || itemGroup || brandInput || from || to) && (
        <p className="text-[11px] text-muted px-0.5">
          Menampilkan {formatNumber(filtered.length)} outlet
          {from && to ? ` · ${from} s/d ${to}` : from ? ` · dari ${from}` : to ? ` · s/d ${to}` : ""}
          {selectedItems.length === 1
            ? ` · item: ${selectedItems[0].name}`
            : selectedItems.length > 1
              ? ` · ${selectedItems.length} item: ${selectedItems.map((i) => i.name).join(", ")}`
              : ""}
          {itemGroup ? ` · kategori: ${itemGroup}` : ""}
          {brandInput ? ` · merk/kata kunci: ${brandInput}` : ""}
          {employeeId ? ` · karyawan: ${employees.find((e) => String(e.id) === employeeId)?.name ?? ""}` : ""}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted font-medium py-8">
          <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
          <span>Memuat data outlet...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-surface/50 p-10 text-center text-xs text-muted">
          Tidak ada data outlet yang sesuai filter.
        </div>
      ) : (
        <SortableTable
          rows={filtered}
          columns={columns}
          rowKey={(o) => o.id}
          defaultSortKey="subtotal"
          caption="Matrix Outlet"
          showTotal
        />
      )}
    </div>
  );
}
