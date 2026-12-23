import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { formatDate, formatNumber, formatRupiah } from "@/lib/format";
import { usePointsSettings } from "@/hooks/usePointsSettings";
import { SortableTable, type Column } from "@/components/SortableTable";

type CustomPointSource = "AKSESORIS" | "TG" | "PETSHOP" | "SP_VOUCHER" | "ATENSI";
type Mode = "day" | "month" | "range";
type BranchFilter = "ALL" | "BANDUNG" | "CIMAHI";

interface SourceMeta {
  key: CustomPointSource;
  label: string;
  shortLabel: string;
  description: string;
}

const SOURCE_OPTIONS: SourceMeta[] = [
  {
    key: "AKSESORIS",
    label: "Poin Aksesoris",
    shortLabel: "Aksesoris",
    description: "Penjualan aksesoris non-TG",
  },
  {
    key: "TG",
    label: "Poin TG",
    shortLabel: "TG",
    description: "Tempered Glass & Hydrogel",
  },
  {
    key: "PETSHOP",
    label: "Poin Petshop",
    shortLabel: "Petshop",
    description: "Produk kategori Petshop",
  },
  {
    key: "SP_VOUCHER",
    label: "Poin SP/Voucher",
    shortLabel: "SP/Voucher",
    description: "SP & aktivasi voucher",
  },
  {
    key: "ATENSI",
    label: "Poin Atensi",
    shortLabel: "Atensi",
    description: "Program atensi karyawan",
  },
];

const DEFAULT_SOURCES: CustomPointSource[] = ["AKSESORIS", "TG", "SP_VOUCHER", "ATENSI"];
const STORAGE_KEY = "analisabee_custom_point_sources_v1";

interface CustomPointRow {
  employeeId: number;
  employeeName: string;
  breakdown: Partial<Record<CustomPointSource, number>>;
  qtyBreakdown: Partial<Record<CustomPointSource, number>>;
  totalPoints: number;
  totalQty: number;
}

interface CustomPointsResponse {
  rows: CustomPointRow[];
  sources: CustomPointSource[];
  allowedSources?: CustomPointSource[];
  from: string;
  to: string;
  pointRate: number;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function currentPeriodMonthStr(periodStartDay: number): string {
  const d = new Date();
  let year = d.getFullYear();
  let month = d.getMonth() + 1;
  if (d.getDate() < periodStartDay) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

function loadSavedSources(): CustomPointSource[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SOURCES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_SOURCES;
    const valid = new Set(SOURCE_OPTIONS.map((s) => s.key));
    const filtered = parsed.filter((x): x is CustomPointSource => typeof x === "string" && valid.has(x as CustomPointSource));
    return filtered.length > 0 ? filtered : DEFAULT_SOURCES;
  } catch {
    return DEFAULT_SOURCES;
  }
}

interface CustomPointsPageProps {
  branch?: "BANDUNG" | "CIMAHI";
}

export function CustomPointsPage({ branch = "BANDUNG" }: CustomPointsPageProps) {
  const [selectedSources, setSelectedSources] = useState<CustomPointSource[]>(loadSavedSources);
  const [branchOverride, setBranchOverride] = useState<{ propBranch: string; value: BranchFilter } | null>(null);
  const branchFilter: BranchFilter =
    branchOverride && branchOverride.propBranch === branch ? branchOverride.value : branch;
  const [mode, setMode] = useState<Mode>("month");
  const [day, setDay] = useState<string>(todayStr);
  const [monthOverride, setMonthOverride] = useState<string | null>(null);
  const [from, setFrom] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [to, setTo] = useState<string>(todayStr);
  const [employeeSearch, setEmployeeSearch] = useState("");

  const { data: settingsData } = usePointsSettings();
  const periodStartDay = settingsData?.periodStartDay ?? 29;
  const month = monthOverride ?? currentPeriodMonthStr(periodStartDay);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedSources));
    } catch {
      // ignore storage errors
    }
  }, [selectedSources]);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    params.set("sources", selectedSources.join(","));
    if (branchFilter !== "ALL") params.set("branch", branchFilter);
    if (mode === "day") {
      params.set("from", day);
      params.set("to", day);
    } else if (mode === "range") {
      params.set("from", from);
      params.set("to", to);
    } else {
      const [y, m] = month.split("-");
      params.set("year", y);
      params.set("month", String(Number(m)));
    }
    return params.toString();
  }, [selectedSources, branchFilter, mode, day, from, to, month]);

  const { data, isLoading, isFetching } = useQuery<CustomPointsResponse>({
    queryKey: ["custom-points", queryParams],
    queryFn: async () => {
      const res = await fetch(`/api/points/custom?${queryParams}`);
      if (!res.ok) throw new Error("Gagal memuat gabungan poin");
      return res.json();
    },
    enabled: selectedSources.length > 0,
  });

  const allowedSet = useMemo(() => {
    if (!data?.allowedSources) return null;
    return new Set(data.allowedSources);
  }, [data]);

  const activeSources = useMemo(
    () =>
      SOURCE_OPTIONS.filter(
        (s) => selectedSources.includes(s.key) && (!allowedSet || allowedSet.has(s.key))
      ),
    [selectedSources, allowedSet]
  );

  const rows = useMemo(() => {
    const base = data?.rows ?? [];
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => r.employeeName.toLowerCase().includes(q));
  }, [data?.rows, employeeSearch]);

  const pointRate = data?.pointRate ?? 0;

  const summary = useMemo(() => {
    let totalPoints = 0;
    let totalQty = 0;
    for (const r of rows) {
      totalPoints += r.totalPoints;
      totalQty += r.totalQty;
    }
    return {
      employeeCount: rows.length,
      totalPoints,
      totalQty,
      totalIncentive: totalPoints * pointRate,
    };
  }, [rows, pointRate]);

  function toggleSource(key: CustomPointSource) {
    setSelectedSources((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  function selectAllSources() {
    setSelectedSources(SOURCE_OPTIONS.map((s) => s.key));
  }

  function clearAllSources() {
    setSelectedSources([]);
  }

  const columns: Column<CustomPointRow>[] = useMemo(() => {
    const cols: Column<CustomPointRow>[] = [
      {
        key: "name",
        label: "Pegawai",
        align: "left",
        accessor: (r) => r.employeeName,
        render: (r) => <span className="font-semibold text-foreground">{r.employeeName}</span>,
      },
      ...activeSources.map<Column<CustomPointRow>>((src) => ({
        key: `src_${src.key}`,
        label: src.shortLabel,
        align: "right",
        accessor: (r) => r.breakdown[src.key] ?? 0,
        render: (r) => {
          const pts = r.breakdown[src.key] ?? 0;
          const qty = r.qtyBreakdown[src.key] ?? 0;
          if (pts === 0 && qty === 0) {
            return <span className="text-muted/60">0</span>;
          }
          return (
            <div className="inline-flex flex-col items-end">
              <span className="font-medium text-foreground">{formatNumber(pts)}</span>
              {qty > 0 && (
                <span className="text-[10px] text-muted">{formatNumber(qty)} qty</span>
              )}
            </div>
          );
        },
        totalRender: (total) => <span className="font-semibold">{formatNumber(total)}</span>,
      })),
      {
        key: "totalQty",
        label: "Total Qty",
        align: "right",
        accessor: (r) => r.totalQty,
        render: (r) => <span className="text-muted">{formatNumber(r.totalQty)}</span>,
        totalRender: (total) => <span>{formatNumber(total)}</span>,
      },
      {
        key: "totalPoints",
        label: "Total Poin",
        align: "right",
        accessor: (r) => r.totalPoints,
        render: (r) => (
          <span className="inline-flex items-center rounded-md bg-accent/10 px-2 py-0.5 font-bold text-accent">
            {formatNumber(r.totalPoints)}
          </span>
        ),
        totalRender: (total) => <span className="font-bold text-accent">{formatNumber(total)}</span>,
      },
    ];

    if (pointRate > 0) {
      cols.push({
        key: "incentive",
        label: "Estimasi Insentif",
        align: "right",
        accessor: (r) => r.totalPoints * pointRate,
        render: (r) => (
          <span className="font-medium text-emerald-700 dark:text-emerald-400">
            {formatRupiah(r.totalPoints * pointRate)}
          </span>
        ),
        totalRender: (total) => (
          <span className="font-bold text-emerald-700 dark:text-emerald-400">
            {formatRupiah(total)}
          </span>
        ),
      });
    }

    return cols;
  }, [activeSources, pointRate]);

  function handleExportExcel() {
    if (rows.length === 0) return;
    const sheetRows = rows.map((r, idx) => {
      const rowObj: Record<string, string | number> = {
        No: idx + 1,
        Pegawai: r.employeeName,
      };
      for (const src of activeSources) {
        rowObj[src.label] = r.breakdown[src.key] ?? 0;
      }
      rowObj["Total Qty"] = r.totalQty;
      rowObj["Total Poin"] = r.totalPoints;
      if (pointRate > 0) {
        rowObj["Estimasi Insentif (Rp)"] = r.totalPoints * pointRate;
      }
      return rowObj;
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, "Gabungan Poin");
    const periodLabel = data ? `${data.from.slice(0, 10)}_${data.to.slice(0, 10)}` : todayStr();
    XLSX.writeFile(wb, `gabungan-poin-${branchFilter.toLowerCase()}-${periodLabel}.xlsx`);
  }

  return (
    <div className="space-y-5">
      {/* Custom Point Source Picker */}
      <div className="rounded-xl border border-border/80 bg-surface p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Pilih Poin yang Akan Dijumlahkan ({activeSources.length} dipilih)
            </h2>
            <p className="text-[11px] text-muted mt-0.5">
              Ceklis jenis poin apa saja yang ingin digabung ke dalam tabel di bawah.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={selectAllSources}
              className="rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-surface-hover transition-all"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              onClick={clearAllSources}
              className="rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-muted hover:text-foreground hover:bg-surface-hover transition-all"
            >
              Hapus Semua
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {SOURCE_OPTIONS.map((src) => {
            const checked = selectedSources.includes(src.key);
            const disabled = allowedSet !== null && !allowedSet.has(src.key);
            return (
              <label
                key={src.key}
                htmlFor={`custom-src-${src.key}`}
                aria-label={src.label}
                className={`flex items-start gap-2.5 rounded-xl border p-3 transition-all cursor-pointer select-none ${
                  disabled
                    ? "opacity-50 cursor-not-allowed border-border/50 bg-surface-subtle"
                    : checked
                      ? "border-accent bg-accent/8 shadow-2xs"
                      : "border-border/80 bg-surface-subtle hover:bg-surface-hover"
                }`}
              >
                <input
                  id={`custom-src-${src.key}`}
                  type="checkbox"
                  checked={checked && !disabled}
                  disabled={disabled}
                  onChange={() => toggleSource(src.key)}
                  className="mt-0.5 h-4 w-4 rounded border-border accent-accent"
                />
                <span className="min-w-0 block">
                  <span className="block text-xs font-semibold text-foreground leading-tight">
                    {src.label}
                  </span>
                  <span className="block text-[10px] text-muted mt-0.5 leading-snug">
                    {disabled ? "Tidak ada akses" : src.description}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Period, Branch & Search Filters */}
      <div className="rounded-xl border border-border/80 bg-surface p-4 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          {/* Branch selector */}
          <div className="flex flex-col gap-1">
            <label htmlFor="custom-points-branch" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Cabang
            </label>
            <select
              id="custom-points-branch"
              value={branchFilter}
              onChange={(e) => setBranchOverride({ propBranch: branch, value: e.target.value as BranchFilter })}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            >
              <option value="ALL">Semua Cabang</option>
              <option value="BANDUNG">Bandung</option>
              <option value="CIMAHI">Cimahi</option>
            </select>
          </div>

          {/* Mode selector */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Mode Periode
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-surface-subtle p-0.5">
              {(["month", "day", "range"] as Mode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-all ${
                    mode === m
                      ? "bg-surface text-foreground font-semibold shadow-2xs"
                      : "text-muted hover:text-foreground font-medium"
                  }`}
                >
                  {m === "month" ? "Per Bulan" : m === "day" ? "Per Hari" : "Per Rentang"}
                </button>
              ))}
            </div>
          </div>

          {mode === "month" && (
            <div className="flex flex-col gap-1">
              <label htmlFor="custom-points-month" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Bulan Periode (Tgl {periodStartDay})
              </label>
              <input
                id="custom-points-month"
                type="month"
                value={month}
                onChange={(e) => setMonthOverride(e.target.value)}
                className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
              />
            </div>
          )}

          {mode === "day" && (
            <div className="flex flex-col gap-1">
              <label htmlFor="custom-points-day" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Tanggal
              </label>
              <input
                id="custom-points-day"
                type="date"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
              />
            </div>
          )}

          {mode === "range" && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="custom-points-from" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Dari Tanggal
                </label>
                <input
                  id="custom-points-from"
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="custom-points-to" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                  Sampai Tanggal
                </label>
                <input
                  id="custom-points-to"
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                  className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
                />
              </div>
            </>
          )}

          {/* Employee search */}
          <div className="flex flex-col gap-1 flex-1 min-w-[180px] max-w-[260px]">
            <label htmlFor="custom-points-search" className="text-[10px] font-semibold uppercase tracking-wider text-muted">
              Cari Pegawai
            </label>
            <input
              id="custom-points-search"
              type="text"
              value={employeeSearch}
              onChange={(e) => setEmployeeSearch(e.target.value)}
              placeholder="Nama pegawai..."
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all"
            />
          </div>

          <div className="ml-auto">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={rows.length === 0}
              className="rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-hover disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              Export Excel
            </button>
          </div>
        </div>

        {data?.from && data?.to && (
          <p className="text-[11px] text-muted">
            Periode aktif: <span className="font-medium text-foreground">{formatDate(data.from)}</span> s/d{" "}
            <span className="font-medium text-foreground">{formatDate(data.to)}</span>
            {isFetching && !isLoading ? " · Memperbarui..." : ""}
          </p>
        )}
      </div>

      {/* KPI Summary */}
      {selectedSources.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border/80 bg-surface p-3.5 shadow-2xs">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Pegawai</div>
            <div className="text-lg font-bold text-foreground mt-1">{formatNumber(summary.employeeCount)}</div>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface p-3.5 shadow-2xs">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Total Poin Gabungan</div>
            <div className="text-lg font-bold text-accent mt-1">{formatNumber(summary.totalPoints)}</div>
          </div>
          <div className="rounded-xl border border-border/80 bg-surface p-3.5 shadow-2xs">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Total Qty</div>
            <div className="text-lg font-bold text-foreground mt-1">{formatNumber(summary.totalQty)}</div>
          </div>
          {pointRate > 0 && (
            <div className="rounded-xl border border-border/80 bg-surface p-3.5 shadow-2xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                Estimasi Insentif ({formatRupiah(pointRate)}/poin)
              </div>
              <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                {formatRupiah(summary.totalIncentive)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Results Table */}
      {selectedSources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-surface/50 p-10 text-center text-xs text-muted">
          Pilih minimal satu jenis poin di atas untuk menampilkan tabel gabungan.
        </div>
      ) : isLoading ? (
        <div className="flex items-center gap-2 text-xs text-muted font-medium py-8">
          <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
          <span>Menghitung gabungan poin...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border/80 bg-surface/50 p-10 text-center text-xs text-muted">
          Belum ada data poin untuk kombinasi dan periode yang dipilih.
        </div>
      ) : (
        <SortableTable
          rows={rows}
          columns={columns}
          rowKey={(r) => r.employeeId}
          defaultSortKey="totalPoints"
          caption="Tabel Gabungan Poin Custom"
          showTotal
        />
      )}
    </div>
  );
}
