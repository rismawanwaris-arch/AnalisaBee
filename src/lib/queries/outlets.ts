import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { EXCLUDE_HIDDEN_ITEMS } from "@/lib/queries/_hiddenItems";
import { buildItemKeywordWhere } from "@/lib/itemKeywords";

export interface OutletSummaryFilters {
  from?: Date;
  to?: Date;
  itemId?: number;
  itemIds?: number[];
  employeeId?: number;
  subtotalMin?: number;
  subtotalMax?: number;
  // Kategori (Item.itemGroup — raw POS "Item Group", same value as the
  // Kategori Item report): exact match against the visible catalog, not free
  // text — the POS only ever exports a small fixed set of these.
  itemGroup?: string;
  // Merk (Item.brand): exact match against the curated value filled via
  // Master Item's optional "Merk" column. Kept for whoever HAS curated it,
  // but most owners haven't — see `itemKeyword` below for the filter that
  // works without any catalog curation at all.
  brand?: string;
  // Free-text substring match against the raw item NAME (case-insensitive) —
  // "tidak terpaku pada item baku yang sudah terdaftar": finds every item
  // whose name contains the keyword (e.g. "ufone" -> every UFONE-branded
  // accessory). Supports multi-keyword combinations using '+' (e.g. "ufone+uime").
  itemKeyword?: string;
}

/** Parses a comma-separated list of positive integer item IDs, capped at 200. */
export function parseItemIdsParam(raw: unknown): number[] | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  const ids = [
    ...new Set(
      raw
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].slice(0, 200);
  return ids.length > 0 ? ids : undefined;
}

function applySaleFilters(where: Prisma.SaleWhereInput, filters: OutletSummaryFilters) {
  if (filters.from || filters.to) {
    where.tanggal = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }
  const resolvedItemIds = filters.itemIds?.length
    ? filters.itemIds
    : filters.itemId
      ? [filters.itemId]
      : undefined;
  if (resolvedItemIds?.length) {
    where.itemId = resolvedItemIds.length === 1 ? resolvedItemIds[0] : { in: resolvedItemIds };
  }
  if (filters.employeeId) where.employeeId = filters.employeeId;
}

export async function getOutletSummary(filters: OutletSummaryFilters = {}) {
  // Not EXCLUDE_HIDDEN_ITEMS's shared object here — itemGroup/brand/keyword
  // need to extend the same `item` clause, and that constant is a shared
  // singleton (mutating it in place would leak across unrelated requests).
  const where: Prisma.SaleWhereInput = {
    outlet: { isHidden: false },
    item: {
      isHidden: false,
      ...(filters.itemGroup ? { itemGroup: filters.itemGroup } : {}),
      ...(filters.brand ? { brand: filters.brand } : {}),
      ...buildItemKeywordWhere(filters.itemKeyword),
    },
  };

  applySaleFilters(where, filters);

  const [sums, outlets] = await Promise.all([
    prisma.sale.groupBy({
      by: ["outletId"],
      where,
      _sum: { qty: true, subtotal: true, labaRugi: true },
      _count: { _all: true },
    }),
    prisma.outlet.findMany({ where: { isHidden: false }, select: { id: true, name: true } }),
  ]);

  const outletById = new Map(outlets.map((o) => [o.id, o.name]));

  let rows = sums
    .map((s) => ({
      id: s.outletId,
      name: outletById.get(s.outletId) ?? "—",
      qty: s._sum.qty ?? 0,
      subtotal: Number(s._sum.subtotal ?? 0),
      labaRugi: Number(s._sum.labaRugi ?? 0),
      transactionCount: s._count._all,
    }))
    .sort((a, b) => b.subtotal - a.subtotal);

  if (filters.subtotalMin !== undefined) rows = rows.filter((r) => r.subtotal >= filters.subtotalMin!);
  if (filters.subtotalMax !== undefined) rows = rows.filter((r) => r.subtotal <= filters.subtotalMax!);

  return rows;
}

export async function getOutletList(includeHidden = false, branch?: "BANDUNG" | "CIMAHI") {
  const [outlets, sums] = await Promise.all([
    prisma.outlet.findMany({
      where: {
        ...(includeHidden ? {} : { isHidden: false }),
        ...(branch ? { branch } : {}),
      },
      orderBy: { name: "asc" },
    }),
    prisma.sale.groupBy({
      by: ["outletId"],
      where: EXCLUDE_HIDDEN_ITEMS,
      _sum: { qty: true, subtotal: true, labaRugi: true },
      _count: { _all: true },
    }),
  ]);

  const sumByOutlet = new Map(sums.map((s) => [s.outletId, s]));

  return outlets
    .map((o) => {
      const s = sumByOutlet.get(o.id);
      return {
        id: o.id,
        name: o.name,
        isHidden: o.isHidden,
        branch: o.branch,
        qty: s?._sum.qty ?? 0,
        subtotal: Number(s?._sum.subtotal ?? 0),
        labaRugi: Number(s?._sum.labaRugi ?? 0),
        transactionCount: s?._count._all ?? 0,
      };
    })
    .sort((a, b) => b.subtotal - a.subtotal);
}

export async function getOutletDetail(outletId: number, filters: OutletSummaryFilters = {}) {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  if (!outlet) return null;

  // Same filters as getOutletSummary (subtotalMin/Max are outlet-level
  // aggregates and don't apply to the per-outlet breakdown).
  const saleWhere: Prisma.SaleWhereInput = {
    outletId,
    item: {
      isHidden: false,
      ...(filters.itemGroup ? { itemGroup: filters.itemGroup } : {}),
      ...(filters.brand ? { brand: filters.brand } : {}),
      ...buildItemKeywordWhere(filters.itemKeyword),
    },
  };
  applySaleFilters(saleWhere, filters);
  const [totals, byItem, byDate, byItemEmployee] = await Promise.all([
    prisma.sale.aggregate({
      where: saleWhere,
      _sum: { qty: true, subtotal: true, labaRugi: true },
      _count: { _all: true },
    }),
    prisma.sale.groupBy({
      by: ["itemId"],
      where: saleWhere,
      _sum: { qty: true, subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 20,
    }),
    prisma.sale.groupBy({
      by: ["tanggal"],
      where: saleWhere,
      _sum: { qty: true, subtotal: true },
      orderBy: { tanggal: "asc" },
    }),
    prisma.sale.groupBy({
      by: ["itemId", "employeeId"],
      where: saleWhere,
      _sum: { qty: true, subtotal: true },
      orderBy: { _sum: { subtotal: "desc" } },
      take: 500,
    }),
  ]);

  const topItemIds = byItem.map((i) => i.itemId);
  const employeeIds = [...new Set(byItemEmployee.map((r) => r.employeeId))];

  const [items, employees] = await Promise.all([
    prisma.item.findMany({ where: { id: { in: topItemIds } } }),
    prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, name: true } }),
  ]);

  const itemById = new Map(items.map((i) => [i.id, i]));
  const employeeById = new Map(employees.map((e) => [e.id, e.name]));

  // Group byItemEmployee by itemId for quick lookup
  const employeesByItem = new Map<number, { employeeId: number; employeeName: string; qty: number; subtotal: number }[]>();
  for (const r of byItemEmployee) {
    if (!employeesByItem.has(r.itemId)) employeesByItem.set(r.itemId, []);
    employeesByItem.get(r.itemId)!.push({
      employeeId: r.employeeId,
      employeeName: employeeById.get(r.employeeId) ?? "—",
      qty: r._sum.qty ?? 0,
      subtotal: Number(r._sum.subtotal ?? 0),
    });
  }
  // Sort each item's employee list by subtotal desc
  for (const list of employeesByItem.values()) {
    list.sort((a, b) => b.subtotal - a.subtotal);
  }

  return {
    outlet: { id: outlet.id, name: outlet.name },
    totals: {
      qty: totals._sum.qty ?? 0,
      subtotal: Number(totals._sum.subtotal ?? 0),
      labaRugi: Number(totals._sum.labaRugi ?? 0),
      transactionCount: totals._count._all,
    },
    topItems: byItem.map((g) => ({
      itemId: g.itemId,
      code: itemById.get(g.itemId)?.code ?? "",
      name: itemById.get(g.itemId)?.name ?? "Tidak diketahui",
      qty: g._sum.qty ?? 0,
      subtotal: Number(g._sum.subtotal ?? 0),
      employees: employeesByItem.get(g.itemId) ?? [],
    })),
    trend: byDate.map((g) => ({
      tanggal: g.tanggal.toISOString(),
      qty: g._sum.qty ?? 0,
      subtotal: Number(g._sum.subtotal ?? 0),
    })),
  };
}
