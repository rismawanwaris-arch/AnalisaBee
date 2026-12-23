import { getLeaderboard, getPointPeriodSetting, type PointsCategory } from "./points";
import { getAttentionLeaderboard } from "./attentionPoints";

export const CUSTOM_POINT_SOURCES = [
  "AKSESORIS",
  "TG",
  "PETSHOP",
  "SP_VOUCHER",
  "ATENSI",
] as const;

export type CustomPointSource = (typeof CUSTOM_POINT_SOURCES)[number];

const SOURCE_SET = new Set<string>(CUSTOM_POINT_SOURCES);

/**
 * Parses a comma-separated `sources` query parameter (or array) into a
 * deduplicated list of valid CustomPointSource values, preserving canonical order.
 */
export function parseCustomPointSources(raw: unknown): CustomPointSource[] {
  const parts: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") parts.push(...item.split(","));
    }
  } else if (typeof raw === "string") {
    parts.push(...raw.split(","));
  }
  const picked = new Set<CustomPointSource>();
  for (const part of parts) {
    const key = part.trim().toUpperCase();
    if (SOURCE_SET.has(key)) {
      picked.add(key as CustomPointSource);
    }
  }
  return CUSTOM_POINT_SOURCES.filter((s) => picked.has(s));
}

export interface CustomPointRow {
  employeeId: number;
  employeeName: string;
  breakdown: Partial<Record<CustomPointSource, number>>;
  qtyBreakdown: Partial<Record<CustomPointSource, number>>;
  totalPoints: number;
  totalQty: number;
}

export interface CustomCombinedLeaderboardResult {
  rows: CustomPointRow[];
  sources: CustomPointSource[];
  from: string;
  to: string;
  pointRate: number;
}

/**
 * Combines points from any subset of the 5 point systems (Aksesoris, TG,
 * Petshop, SP/Voucher, Atensi) per employee for the requested period and branch.
 */
export async function getCustomCombinedLeaderboard(
  from: Date,
  to: Date,
  sources: CustomPointSource[],
  branch?: "BANDUNG" | "CIMAHI"
): Promise<CustomCombinedLeaderboardResult> {
  const uniqueSources = CUSTOM_POINT_SOURCES.filter((s) => sources.includes(s));
  const settings = await getPointPeriodSetting();

  if (uniqueSources.length === 0) {
    return {
      rows: [],
      sources: [],
      from: from.toISOString(),
      to: to.toISOString(),
      pointRate: settings.pointRupiahRate ?? 0,
    };
  }

  const results = await Promise.all(
    uniqueSources.map(async (source) => {
      if (source === "ATENSI") {
        const res = await getAttentionLeaderboard(from, to, branch);
        return {
          source,
          rows: res.rows.map((r) => ({
            employeeId: r.employeeId,
            employeeName: r.employeeName,
            totalPoints: r.totalPoints,
            qty: r.totalQty,
          })),
        };
      }
      const res = await getLeaderboard(from, to, branch, source as PointsCategory);
      return {
        source,
        rows: res.rows.map((r) => ({
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          totalPoints: r.totalPoints,
          qty: r.pointItemsQty,
        })),
      };
    })
  );

  const byEmployee = new Map<number, CustomPointRow>();

  for (const { source, rows } of results) {
    for (const r of rows) {
      let emp = byEmployee.get(r.employeeId);
      if (!emp) {
        emp = {
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          breakdown: {},
          qtyBreakdown: {},
          totalPoints: 0,
          totalQty: 0,
        };
        byEmployee.set(r.employeeId, emp);
      }
      emp.breakdown[source] = (emp.breakdown[source] ?? 0) + r.totalPoints;
      emp.qtyBreakdown[source] = (emp.qtyBreakdown[source] ?? 0) + r.qty;
      emp.totalPoints += r.totalPoints;
      emp.totalQty += r.qty;
    }
  }

  const rows = [...byEmployee.values()].sort(
    (a, b) => b.totalPoints - a.totalPoints || a.employeeName.localeCompare(b.employeeName)
  );

  return {
    rows,
    sources: uniqueSources,
    from: from.toISOString(),
    to: to.toISOString(),
    pointRate: settings.pointRupiahRate ?? 0,
  };
}
