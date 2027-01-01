import { useCallback, useEffect, useRef, useState } from "react";
import { formatNumber } from "@/lib/format";
import { ThemeToggle } from "@/components/ThemeToggle";

interface CategoryPointRow {
  category: string;
  points: number;
  qty: number;
}

interface PublicPointsRow {
  employeeId: number;
  employeeName: string;
  outlet: string | null;
  totalPoints: number;
  pointItemsQty: number;
  achievementPct: number;
  categoryBreakdown: CategoryPointRow[];
}

interface PublicPointsDashboard {
  rows: PublicPointsRow[];
  from: string;
  to: string;
  pointTarget: number;
  outlets: { id: number; name: string }[];
}

interface ItemPointBreakdownRow {
  itemId: number;
  itemName: string;
  itemGroup: string | null;
  qty: number;
  pointsPerUnit: number;
  totalPoints: number;
}

const RANK_BADGE = [
  "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  "bg-slate-400/15 text-slate-500 dark:text-slate-300 border-slate-400/30",
  "bg-orange-600/15 text-orange-600 dark:text-orange-400 border-orange-600/30",
];

type PublicCategory = "PETSHOP" | "AKSESORIS" | "SP_VOUCHER" | "TG" | "ATENSI";

// Bandung sells accessories, tempered glass, petshop goods and SIM/voucher products, so
// (like the internal /points split) the public wallboard is separate
// pages, not one mixed leaderboard.
const CATEGORY_META: Record<PublicCategory, { title: string; subtitle: string; path: string }> = {
  AKSESORIS: { title: "Aksesoris", subtitle: "aksesoris", path: "/papan-poin" },
  TG: { title: "Tempered Glass", subtitle: "tempered glass (TG)", path: "/papan-poin/tg" },
  PETSHOP: { title: "Petshop", subtitle: "petshop", path: "/papan-poin/petshop" },
  SP_VOUCHER: { title: "SP/Voucher (di aktivasi)", subtitle: "SP/voucher (di aktivasi)", path: "/papan-poin/sp" },
  ATENSI: { title: "Poin Atensi", subtitle: "program poin atensi", path: "/papan-poin/atensi" },
};

function getCategoryPath(category: PublicCategory, branch: "BANDUNG" | "CIMAHI"): string {
  if (branch === "CIMAHI") {
    if (category === "TG") return "/papan-poin/cimahi/tg";
    if (category === "PETSHOP") return "/papan-poin/cimahi/petshop";
    if (category === "SP_VOUCHER") return "/papan-poin/cimahi/sp";
    if (category === "ATENSI") return "/papan-poin/cimahi/atensi";
    return "/papan-poin/cimahi";
  }
  return CATEGORY_META[category].path;
}

function getBranchSwitchPath(targetBranch: "BANDUNG" | "CIMAHI", category?: PublicCategory): string {
  if (!category || category === "AKSESORIS") {
    return targetBranch === "CIMAHI" ? "/papan-poin/cimahi" : "/papan-poin";
  }
  const suffix =
    category === "TG"
      ? "tg"
      : category === "PETSHOP"
      ? "petshop"
      : category === "ATENSI"
      ? "atensi"
      : "sp";
  return targetBranch === "CIMAHI" ? `/papan-poin/cimahi/${suffix}` : `/papan-poin/${suffix}`;
}

interface EmployeePointsDashboardPageProps {
  // Which board this is. Omit for the pre-split, combined behavior (kept
  // only so the route can't 500 if ever hit bare).
  category?: PublicCategory;
  branch?: "BANDUNG" | "CIMAHI";
}

// This page is intentionally standalone and public — no login, no
// AuthContext, no sidebar. It's meant to run unattended on a tablet/TV per
// outlet, so it auto-refreshes on its own rather than waiting for a click.
export function EmployeePointsDashboardPage({
  category,
  branch = "BANDUNG",
}: EmployeePointsDashboardPageProps = {}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [outletId, setOutletId] = useState("");
  const [data, setData] = useState<PublicPointsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [breakdown, setBreakdown] = useState<ItemPointBreakdownRow[] | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);

  const loadSeq = useRef(0);
  const hasLoadedOnce = useRef(false);
  // Becomes true the moment the person edits either date input by hand.
  // Until then, the board keeps following the server's "current month cycle"
  // default on every refresh, so it rolls over on its own right after the
  // period boundary (e.g. midnight on the 29th) instead of freezing on
  // whatever range happened to be default when the tablet was last touched.
  const rangeTouchedRef = useRef(false);

  const queryParams = useCallback(() => {
    const params = new URLSearchParams();
    if (rangeTouchedRef.current) {
      if (from) params.set("from", from);
      if (to) params.set("to", to);
    }
    if (outletId) params.set("outletId", outletId);
    if (category) params.set("category", category);
    if (branch) params.set("branch", branch);
    return params;
  }, [from, to, outletId, category, branch]);

  const isAttention = category === "ATENSI";

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    if (!hasLoadedOnce.current) setLoading(true); // only spin on the very first load, not on background auto-refresh
    try {
      const endpoint = isAttention
        ? `/api/public/points/attention/dashboard?${queryParams().toString()}`
        : `/api/public/points/dashboard?${queryParams().toString()}`;
      const res = await fetch(endpoint);
      if (seq !== loadSeq.current) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || "Gagal memuat data.");
        return;
      }
      setError(null);
      const json: PublicPointsDashboard = await res.json();
      setData(json);
      // Reflect the server's default range in the inputs as long as the
      // person hasn't picked their own — see rangeTouchedRef above.
      if (!rangeTouchedRef.current) {
        setFrom(json.from.slice(0, 10));
        setTo(json.to.slice(0, 10));
      }
    } catch {
      if (seq === loadSeq.current) setError("Terjadi kesalahan jaringan.");
    } finally {
      if (seq === loadSeq.current) {
        setLoading(false);
        hasLoadedOnce.current = true;
      }
    }
  }, [isAttention, queryParams]);

  useEffect(() => {
    load();
    setExpandedId(null);
    setBreakdown(null);
  }, [load]);

  // Unattended auto-refresh so a tablet/TV stays current without anyone touching it.
  useEffect(() => {
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  async function toggleExpand(employeeId: number) {
    if (expandedId === employeeId) {
      setExpandedId(null);
      setBreakdown(null);
      return;
    }
    setExpandedId(employeeId);
    setBreakdown(null);
    setBreakdownLoading(true);
    try {
      const endpoint = isAttention
        ? `/api/public/points/attention/employee/${employeeId}?${queryParams().toString()}`
        : `/api/public/points/employee/${employeeId}?${queryParams().toString()}`;
      const res = await fetch(endpoint);
      if (res.ok) {
        const raw = await res.json();
        if (isAttention && Array.isArray(raw)) {
          setBreakdown(
            raw.map((r: { programId: number; programName: string; qty: number; pointsPerUnit: number; totalPoints: number }) => ({
              itemId: r.programId,
              itemName: r.programName,
              itemGroup: null,
              qty: r.qty,
              pointsPerUnit: r.pointsPerUnit,
              totalPoints: r.totalPoints,
            }))
          );
        } else {
          setBreakdown(raw);
        }
      }
    } catch {
      // ignore — the row just won't expand with detail
    } finally {
      setBreakdownLoading(false);
    }
  }

  const branchLabel = branch === "CIMAHI" ? "Cimahi" : "Bandung";
  const otherBranch = branch === "CIMAHI" ? "BANDUNG" : "CIMAHI";
  const otherBranchLabel = otherBranch === "CIMAHI" ? "Cimahi" : "Bandung";

  return (
    <div className="min-h-screen px-4 py-5 md:px-8 md:py-7">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Floating Liquid Glass Wallboard Header */}
        <header className="rounded-[26px] liquid-glass-chrome px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-[13px] app-icon-glass text-white grid place-items-center text-xs font-bold shrink-0">
                BE
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-accent/14 text-accent border border-accent/25">
                    Cabang {branchLabel}
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Auto-refresh 60s
                  </span>
                </div>
                <h1 className="text-xl md:text-2xl font-semibold tracking-[-0.025em] text-foreground mt-1">
                  Papan Poin Karyawan{category ? ` — ${CATEGORY_META[category].title}` : ""}
                </h1>
                <p className="text-xs text-muted">
                  {isAttention
                    ? `Peringkat pencapaian program poin atensi · Cabang ${branchLabel}`
                    : `Peringkat pencapaian poin penjualan ${category ? CATEGORY_META[category].subtitle : ""} · Cabang ${branchLabel}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                href={getBranchSwitchPath(otherBranch, category)}
                className="inline-flex items-center gap-1 rounded-full liquid-glass-pill px-3 py-1.5 text-xs font-semibold text-accent hover:bg-surface-hover transition-colors"
              >
                Cabang {otherBranchLabel} ↗
              </a>
              <ThemeToggle />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-border/50">
            {(Object.keys(CATEGORY_META) as PublicCategory[]).map((c) => {
              const active = c === (category ?? "AKSESORIS");
              return (
                <a
                  key={c}
                  href={getCategoryPath(c, branch)}
                  className={`px-3 py-1 rounded-full text-xs transition-all ${
                    active
                      ? "btn-liquid-primary font-semibold"
                      : "liquid-glass-pill text-muted hover:text-foreground font-medium"
                  }`}
                >
                  {CATEGORY_META[c].title}
                </a>
              );
            })}
          </div>
        </header>

        {/* Filters */}
        <div className="rounded-[22px] glass-surface-card p-3.5 flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={from}
              onChange={(e) => {
                rangeTouchedRef.current = true;
                setFrom(e.target.value);
              }}
              className="rounded-xl border border-border/80 bg-surface-subtle/80 px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all"
            />
            <span className="text-muted text-xs">–</span>
            <input
              type="date"
              value={to}
              onChange={(e) => {
                rangeTouchedRef.current = true;
                setTo(e.target.value);
              }}
              className="rounded-xl border border-border/80 bg-surface-subtle/80 px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all"
            />
          </div>
          <select
            value={outletId}
            onChange={(e) => setOutletId(e.target.value)}
            className="rounded-xl border border-border/80 bg-surface-subtle/80 px-3 py-1.5 text-xs text-foreground min-w-40 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all"
          >
            <option value="">Semua Outlet</option>
            {data?.outlets.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          {data && !isAttention && (
            data.pointTarget > 0 ? (
              <span className="text-[11px] tabular-nums text-muted bg-surface-subtle border border-border/60 rounded-full px-3 py-1 font-medium">
                Target: {formatNumber(data.pointTarget)} poin
              </span>
            ) : (
              <span className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/12 border border-amber-500/30 rounded-full px-3 py-1 font-medium">
                Target belum diatur
              </span>
            )
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3 text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center p-16 text-xs text-muted">
            <span className="w-2 h-2 rounded-full bg-accent animate-ping mr-2" />
            Memuat papan poin...
          </div>
        ) : data && data.rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/70 p-10 text-center text-xs text-muted">
            Belum ada data poin untuk periode/outlet ini.
          </div>
        ) : data ? (
          <div className="space-y-2.5">
            {data.rows.map((row, idx) => {
              const pct = Math.min(100, Math.max(0, row.achievementPct));
              const hit = row.achievementPct >= 100 && data.pointTarget > 0;
              const expanded = expandedId === row.employeeId;
              return (
                <div key={row.employeeId} className="rounded-[22px] glass-surface-table overflow-hidden">
                  <button
                    type="button"
                    onClick={() => toggleExpand(row.employeeId)}
                    className="w-full p-4 flex items-center gap-4 text-left hover:bg-surface-hover transition-colors"
                  >
                    <div
                      className={`w-9 h-9 shrink-0 rounded-full border grid place-items-center text-xs font-bold tabular-nums ${
                        idx < 3 ? RANK_BADGE[idx] : "bg-surface-subtle text-muted border-border/70"
                      }`}
                    >
                      {idx + 1}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 flex-wrap">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <span className="text-sm font-semibold tracking-[-0.015em] text-foreground truncate">{row.employeeName}</span>
                          {row.outlet && <span className="text-[11px] text-muted">{row.outlet}</span>}
                          <svg
                            width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
                            className={`text-muted transition-transform shrink-0 ${expanded ? "rotate-180" : ""}`}
                          >
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-base tabular-nums font-semibold tracking-[-0.02em] text-foreground">{formatNumber(row.totalPoints)}</span>
                          {data.pointTarget > 0 ? (
                            <>
                              <span className="text-[11px] text-muted"> / {formatNumber(data.pointTarget)} poin</span>
                              <span className={`ml-2 text-[11px] font-bold ${hit ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>
                                {row.achievementPct.toFixed(0)}%
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-muted"> poin</span>
                          )}
                        </div>
                      </div>
                      {/* Without a target there's nothing to show progress against — a
                          0%-filled bar next to a real point count reads as "achieved
                          nothing", which is misleading, so the bar itself is skipped. */}
                      {data.pointTarget > 0 && (
                        <div className="h-2 rounded-full bg-surface-subtle overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${hit ? "bg-emerald-500" : "bg-accent"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                      {row.categoryBreakdown.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {row.categoryBreakdown.map((c) => (
                            <span
                              key={c.category}
                              className="text-[10px] font-medium text-muted bg-surface-subtle border border-border/60 rounded px-1.5 py-0.5"
                            >
                              {c.category} {c.points >= 0 ? `+${formatNumber(c.points)}` : formatNumber(c.points)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div className="border-t border-border/60 bg-surface-subtle/40">
                      {breakdownLoading ? (
                        <div className="px-4 py-4 text-center text-[11px] text-muted">Memuat detail...</div>
                      ) : breakdown && breakdown.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-border/60 text-left">
                                <th className="px-4 py-2 font-semibold text-[10px] uppercase text-muted">
                                  {isAttention ? "Program Atensi" : "Nama Item"}
                                </th>
                                <th className="px-4 py-2 text-right font-semibold text-[10px] uppercase text-muted">Qty</th>
                                <th className="px-4 py-2 text-right font-semibold text-[10px] uppercase text-muted">
                                  {isAttention ? "Poin / Aktivitas" : "Poin / Pcs"}
                                </th>
                                <th className="px-4 py-2 text-right font-semibold text-[10px] uppercase text-muted">Subtotal Poin</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/40">
                              {breakdown.map((item) => (
                                <tr key={item.itemId}>
                                  <td className="px-4 py-2 text-foreground">{item.itemName}</td>
                                  <td className="px-4 py-2 text-right font-mono text-muted">{formatNumber(item.qty)}</td>
                                  <td className="px-4 py-2 text-right font-mono text-muted">+{formatNumber(item.pointsPerUnit)}</td>
                                  <td className="px-4 py-2 text-right font-mono font-bold text-accent">{formatNumber(item.totalPoints)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="px-4 py-4 text-center text-[11px] text-muted">Tidak ada rincian item untuk periode ini.</div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
