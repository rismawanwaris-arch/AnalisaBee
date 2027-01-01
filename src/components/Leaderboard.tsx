import { Link } from "react-router-dom";
import { formatNumber, formatRupiah } from "@/lib/format";

export interface LeaderboardRow {
  id: number;
  href: string;
  label: string;
  qty: number;
  subtotal: number;
}

export function Leaderboard({
  title,
  rows,
  unit = "pcs",
  delayMs = 0,
}: {
  title: string;
  rows: LeaderboardRow[];
  unit?: string;
  delayMs?: number;
}) {
  const max = Math.max(1, ...rows.map((r) => r.subtotal));

  return (
    <div
      style={{ animationDelay: `${delayMs}ms` }}
      className="animate-enter rounded-[22px] glass-surface-table overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-border/80 flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-[-0.01em] text-foreground">{title}</h3>
        <span className="text-[11px] tabular-nums text-muted bg-surface-subtle border border-border/60 rounded-full px-2.5 py-0.5 font-medium">
          Top {rows.length}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted py-8 text-center">Belum ada data untuk periode ini.</p>
      ) : (
        <div className="divide-y divide-border/60">
          {rows.map((r, i) => {
            const rank = i + 1;
            const isTop3 = rank <= 3;
            const pct = Math.max(4, Math.round((r.subtotal / max) * 100));

            return (
              <Link
                key={r.id}
                to={r.href}
                style={{ animationDelay: `${delayMs + i * 40}ms` }}
                className="animate-enter group block px-5 py-3 hover:bg-surface-hover transition-all"
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <div className="flex items-center min-w-0 gap-2.5">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold tabular-nums shrink-0 transition-transform group-hover:scale-105 ${
                        rank === 1
                          ? "bg-amber-500/18 text-amber-600 dark:text-amber-400 border border-amber-500/35"
                          : rank === 2
                          ? "bg-slate-500/15 text-slate-600 dark:text-slate-300 border border-slate-400/35"
                          : rank === 3
                          ? "bg-orange-500/18 text-orange-600 dark:text-orange-400 border border-orange-500/35"
                          : "bg-surface-subtle text-muted border border-border/60 font-medium"
                      }`}
                    >
                      {rank}
                    </span>
                    <span className="truncate text-xs font-medium text-foreground group-hover:text-accent transition-colors">
                      {r.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums text-xs">
                    <span className="text-[11px] text-muted">{formatNumber(r.qty)} {unit}</span>
                    <span className="font-semibold text-foreground">{formatRupiah(r.subtotal)}</span>
                  </div>
                </div>

                <div
                  className="w-full h-1.5 bg-surface-subtle rounded-full overflow-hidden ml-8.5"
                  style={{ width: "calc(100% - 2.25rem)" }}
                >
                  <div
                    className={`animate-bar-grow h-full rounded-full transition-all duration-300 ${
                      isTop3
                        ? "bg-gradient-to-r from-[#007aff] to-[#38bdf8]"
                        : "bg-slate-400/60 dark:bg-slate-500/60"
                    }`}
                    style={{
                      width: `${pct}%`,
                      animationDelay: `${delayMs + i * 45 + 140}ms`,
                    }}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
