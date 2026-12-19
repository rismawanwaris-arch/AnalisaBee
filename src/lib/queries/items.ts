import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { parseMasterItemBuffer } from "@/lib/parseMasterItems";

export type ItemBranch = "BANDUNG" | "CIMAHI";

export async function searchItems(q: string, limit = 20, branch?: ItemBranch) {
  return prisma.item.findMany({
    where: {
      isHidden: false,
      ...(branch ? { branch } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: Math.min(limit, 50),
  });
}

/** Full item catalog (id/code/name/itemGroup/branch only), for pages that
 *  filter client-side instead of round-tripping per keystroke — worth it
 *  because the catalog is small and bounded (hundreds of SKUs per branch,
 *  not an ever-growing log like Sale), unlike searchItems's capped/paginated
 *  dropdown use. `branch` is included because code is only unique per
 *  branch — two branches can show the same code for different products. */
export async function listAllItems() {
  return prisma.item.findMany({
    where: { isHidden: false },
    select: { id: true, code: true, name: true, itemGroup: true, branch: true },
    orderBy: { name: "asc" },
  });
}

export interface ItemFilterOptions {
  itemGroups: string[];
  brands: string[];
}

/** Distinct kategori (Item Grup) and merk (brand) values currently in the
 *  visible catalog — powers the Kategori/Merk filter dropdowns on Performa
 *  Outlet. Hidden items don't contribute, same as every other catalog list.
 *  `brands` will be sparse until Master Item files with a "Merk" column are
 *  (re-)imported — the field is optional and starts empty on every item. */
export async function getItemFilterOptions(): Promise<ItemFilterOptions> {
  const [groups, brands] = await Promise.all([
    prisma.item.findMany({
      where: { isHidden: false, itemGroup: { not: null } },
      select: { itemGroup: true },
      distinct: ["itemGroup"],
    }),
    prisma.item.findMany({
      where: { isHidden: false, brand: { not: null } },
      select: { brand: true },
      distinct: ["brand"],
    }),
  ]);
  return {
    itemGroups: groups
      .map((g) => g.itemGroup!.trim())
      .filter((g) => g !== "")
      .sort((a, b) => a.localeCompare(b)),
    brands: brands
      .map((b) => b.brand!.trim())
      .filter((b) => b !== "")
      .sort((a, b) => a.localeCompare(b)),
  };
}

/** Full catalog WITH hidden items and lifetime sales sums — for the "Visibilitas
 *  Item" settings panel only. Mirrors getOutletList / getEmployeeList. */
export async function listItemsForVisibility() {
  const [items, sums] = await Promise.all([
    prisma.item.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        itemGroup: true,
        branch: true,
        isHidden: true,
        isFromSalesImport: true,
      },
      orderBy: { name: "asc" },
    }),
    prisma.sale.groupBy({
      by: ["itemId"],
      _sum: { qty: true, subtotal: true },
      _count: { _all: true },
    }),
  ]);

  const sumByItem = new Map(sums.map((s) => [s.itemId, s]));

  return items
    .map((i) => {
      const s = sumByItem.get(i.id);
      return {
        id: i.id,
        code: i.code,
        name: i.name,
        itemGroup: i.itemGroup,
        branch: i.branch,
        isHidden: i.isHidden,
        isFromSalesImport: i.isFromSalesImport,
        qty: s?._sum.qty ?? 0,
        subtotal: Number(s?._sum.subtotal ?? 0),
        transactionCount: s?._count._all ?? 0,
      };
    })
    .sort((a, b) => b.subtotal - a.subtotal);
}

// ==========================================
// MASTER ITEM IMPORT — the source of truth for item code -> name/kategori
// per cabang, uploaded by master via Settings. Independent from sales
// import: sales import only MATCHES against this list (see importSales.ts),
// it no longer invents item definitions from whatever a transaction file
// happens to say.
// ==========================================

const PREVIEW_CHANGE_CAP = 500;

export interface MasterItemChangeRow {
  rowNumber: number;
  code: string;
  name: string;
  itemGroup: string | null;
  brand: string | null;
  status: "NEW" | "UPDATE";
  previousName?: string;
  previousItemGroup?: string | null;
  previousBrand?: string | null;
}

export interface MasterItemPreview {
  branch: ItemBranch;
  totalRows: number;
  newCount: number;
  updateCount: number;
  unchangedCount: number;
  duplicateInFileCount: number;
  errorCount: number;
  errors: { rowNumber: number; message: string }[];
  /** NEW + UPDATE rows only, capped — UNCHANGED rows aren't worth listing. */
  changes: MasterItemChangeRow[];
}

/** Dry-run: classifies every master-item row as NEW / UPDATE / UNCHANGED
 *  against the current (code, branch) catalog, without writing anything.
 *  Mirrors previewSalesFile's preview-before-commit pattern. */
export async function previewMasterItemImport(
  buffer: Buffer,
  branch: ItemBranch
): Promise<MasterItemPreview> {
  const { rows, errors, duplicateInFileCount, totalRows } = parseMasterItemBuffer(buffer);

  const existing = await prisma.item.findMany({
    where: { branch, code: { in: rows.map((r) => r.code) } },
    select: { code: true, name: true, itemGroup: true, brand: true },
  });
  const existingByCode = new Map(existing.map((i) => [i.code, i]));

  let newCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  const changes: MasterItemChangeRow[] = [];

  for (const r of rows) {
    const ex = existingByCode.get(r.code);
    if (!ex) {
      newCount++;
      if (changes.length < PREVIEW_CHANGE_CAP) changes.push({ ...r, status: "NEW" });
    } else if (ex.name !== r.name || (ex.itemGroup ?? null) !== r.itemGroup || (ex.brand ?? null) !== r.brand) {
      updateCount++;
      if (changes.length < PREVIEW_CHANGE_CAP) {
        changes.push({
          ...r,
          status: "UPDATE",
          previousName: ex.name,
          previousItemGroup: ex.itemGroup,
          previousBrand: ex.brand,
        });
      }
    } else {
      unchangedCount++;
    }
  }

  return {
    branch,
    totalRows,
    newCount,
    updateCount,
    unchangedCount,
    duplicateInFileCount,
    errorCount: errors.length,
    errors: errors.slice(0, 50),
    changes,
  };
}

export interface MasterItemImportSummary {
  branch: ItemBranch;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  duplicateInFileCount: number;
  errorCount: number;
}

const UPDATE_CHUNK_SIZE = 200;

/** Upserts the master item list for one branch by (code, branch): creates
 *  rows that don't exist yet, updates name/itemGroup/brand where they
 *  changed, and clears isFromSalesImport on any match — an official master
 *  definition always wins over a fallback one created during sales import. */
export async function importMasterItems(
  buffer: Buffer,
  branch: ItemBranch
): Promise<MasterItemImportSummary> {
  const { rows, errors, duplicateInFileCount, totalRows } = parseMasterItemBuffer(buffer);

  const existing = await prisma.item.findMany({
    where: { branch, code: { in: rows.map((r) => r.code) } },
    select: { id: true, code: true, name: true, itemGroup: true, brand: true },
  });
  const existingByCode = new Map(existing.map((i) => [i.code, i]));

  const toCreate: { code: string; name: string; itemGroup: string | null; brand: string | null }[] = [];
  const toUpdate: { id: number; name: string; itemGroup: string | null; brand: string | null }[] = [];
  let unchangedCount = 0;

  for (const r of rows) {
    const ex = existingByCode.get(r.code);
    if (!ex) {
      toCreate.push({ code: r.code, name: r.name, itemGroup: r.itemGroup, brand: r.brand });
    } else if (ex.name !== r.name || (ex.itemGroup ?? null) !== r.itemGroup || (ex.brand ?? null) !== r.brand) {
      toUpdate.push({ id: ex.id, name: r.name, itemGroup: r.itemGroup, brand: r.brand });
    } else {
      unchangedCount++;
    }
  }

  if (toCreate.length) {
    await prisma.item.createMany({
      data: toCreate.map((i) => ({ ...i, branch, isFromSalesImport: false })),
      skipDuplicates: true,
    });
  }

  for (let i = 0; i < toUpdate.length; i += UPDATE_CHUNK_SIZE) {
    const chunk = toUpdate.slice(i, i + UPDATE_CHUNK_SIZE);
    await prisma.$transaction(
      chunk.map((u) =>
        prisma.item.update({
          where: { id: u.id },
          data: { name: u.name, itemGroup: u.itemGroup, brand: u.brand, isFromSalesImport: false },
        })
      )
    );
  }

  return {
    branch,
    totalRows,
    createdCount: toCreate.length,
    updatedCount: toUpdate.length,
    unchangedCount,
    duplicateInFileCount,
    errorCount: errors.length,
  };
}

const KNOWN_BRANDS_FOR_TEMPLATE = [
  // Petshop
  "CAT CHOIZE", "CAT LEZATO", "LIFE CAT", "CATTIE CARE", "CRYSTAL KITTY",
  "FURLOVE", "BOLT", "KUCINGKU", "CHESTER", "CUTIES", "CUTTIES", "EXCEL",
  "FELIBITE", "LUMINA", "WHISKAS", "LIEBAO", "BEAUTY",
  // Aksesoris HP
  "ROBOT", "UFONE", "VIVAN", "MINIMO", "REXI", "RAPA", "UI ME", "OLIKE", "FOOMEE", "JETE", "REDSKULL", "VGEN", "JOYKO",
  // Voucher / SP
  "TELKOMSEL", "INDOSAT", "SMARTFREN", "SMART", "AXIS", "TRI", "XL",
].sort((a, b) => b.length - a.length);

function suggestBrandFromName(name: string): string {
  const upper = name.toUpperCase();
  if (/\bUIME\b|\bUI[- ]ME\b|\bDCG01\b/.test(upper)) return "UI ME";
  for (const brand of KNOWN_BRANDS_FOR_TEMPLATE) {
    const re = new RegExp(`(^|[^A-Z0-9])${brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Z0-9]|$)`);
    if (re.test(upper)) return brand;
  }
  return "";
}

/**
 * Generates an Excel (.xlsx) buffer formatted for Master Item import per branch.
 * - `mode = "catalog"` (default): exports all existing items in `branch` with
 *   columns `Kode Item`, `Nama Item`, `Item Grup`, `Merk` (auto-suggested if blank).
 * - `mode = "empty"`: exports a starter template with example rows for `branch`.
 */
export async function generateMasterItemTemplateBuffer(
  branch: ItemBranch,
  mode: "catalog" | "empty" = "catalog"
): Promise<Buffer> {
  let rows: { "Kode Item": string; "Nama Item": string; "Item Grup": string; Merk: string }[];

  if (mode === "empty") {
    rows =
      branch === "BANDUNG"
        ? [
            {
              "Kode Item": "002953",
              "Nama Item": "KABEL DATA UI ME DCG01-CC 60W C TO C",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UI ME",
            },
            {
              "Kode Item": "002604",
              "Nama Item": "KABEL DATA UI ME DCG01-M FLEX TUBE 2.4A USB MIKRO",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UI ME",
            },
            {
              "Kode Item": "002592",
              "Nama Item": "BATOK UFONE GC01 2.4A",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UFONE",
            },
          ]
        : [
            {
              "Kode Item": "001100",
              "Nama Item": "BATOK CHARGER UI ME PC09 TYPE C PD30W",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UI ME",
            },
            {
              "Kode Item": "001273",
              "Nama Item": "KABEL DATA UI ME DCG01-M FLEX TUBE 2.4A USB MIKRO",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UI ME",
            },
            {
              "Kode Item": "001104",
              "Nama Item": "BATOK UFONE GC01 2.4A",
              "Item Grup": "ACC CAMPURAN NEW",
              Merk: "UFONE",
            },
          ];
  } else {
    const items = await prisma.item.findMany({
      where: { branch },
      select: { code: true, name: true, itemGroup: true, brand: true },
      orderBy: [{ itemGroup: "asc" }, { name: "asc" }],
    });
    rows = items.map((i) => ({
      "Kode Item": i.code,
      "Nama Item": i.name,
      "Item Grup": i.itemGroup ?? "",
      Merk: i.brand?.trim() || suggestBrandFromName(i.name),
    }));
  }

  const ws = XLSX.utils.json_to_sheet(rows, {
    header: ["Kode Item", "Nama Item", "Item Grup", "Merk"],
  });
  ws["!cols"] = [{ wch: 15 }, { wch: 48 }, { wch: 22 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Table List");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

export interface ItemCategoryRow {
  itemId: number;
  code: string;
  name: string;
  itemGroup: string;
  qty: number;
  subtotal: number;
  labaRugi: number;
}

export async function getItemsByCategory(range: { from?: Date; to?: Date } = {}): Promise<ItemCategoryRow[]> {
  const { from, to } = range;
  const where = {
    item: { isHidden: false },
    ...(from || to
      ? { tanggal: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };

  const sums = await prisma.sale.groupBy({
    by: ["itemId"],
    where,
    _sum: { qty: true, subtotal: true, labaRugi: true },
    orderBy: { _sum: { subtotal: "desc" } },
    take: 500,
  });

  const itemIds = sums.map((s) => s.itemId);
  const items = await prisma.item.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, code: true, name: true, itemGroup: true },
  });
  const itemById = new Map(items.map((i) => [i.id, i]));

  return sums
    .map((s) => {
      const item = itemById.get(s.itemId);
      return {
        itemId: s.itemId,
        code: item?.code ?? "",
        name: item?.name ?? "—",
        itemGroup: item?.itemGroup?.trim() || "Tanpa Kategori",
        qty: s._sum.qty ?? 0,
        subtotal: Number(s._sum.subtotal ?? 0),
        labaRugi: Number(s._sum.labaRugi ?? 0),
      };
    })
    .sort((a, b) => b.subtotal - a.subtotal);
}

export async function getItemDetail(itemId: number, range: { from?: Date; to?: Date } = {}) {
  const item = await prisma.item.findUnique({ where: { id: itemId } });
  if (!item) return null;

  const { from, to } = range;
  const where = {
    itemId,
    ...(from || to
      ? {
          tanggal: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  };

  const [byOutletDate, totals] = await Promise.all([
    prisma.sale.groupBy({
      by: ["outletId", "tanggal"],
      where,
      _sum: { qty: true, subtotal: true, labaRugi: true },
      _count: { _all: true },
      orderBy: [{ tanggal: "asc" }],
    }),
    prisma.sale.aggregate({
      where,
      _sum: { qty: true, subtotal: true, labaRugi: true },
      _count: { _all: true },
    }),
  ]);

  const outletIds = [...new Set(byOutletDate.map((g) => g.outletId))];
  const outlets = await prisma.outlet.findMany({ where: { id: { in: outletIds } } });

  const outletNameById = new Map(outlets.map((o) => [o.id, o.name]));

  const rows = byOutletDate
    .map((g) => ({
      outletId: g.outletId,
      outletName: outletNameById.get(g.outletId) ?? "Tidak diketahui",
      tanggal: g.tanggal.toISOString(),
      qty: g._sum.qty ?? 0,
      subtotal: Number(g._sum.subtotal ?? 0),
      labaRugi: Number(g._sum.labaRugi ?? 0),
      transactionCount: g._count._all,
    }))
    .sort(
      (a, b) =>
        new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime() ||
        a.outletName.localeCompare(b.outletName)
    );

  const byOutletMap = new Map<
    number,
    { outletId: number; outletName: string; qty: number; subtotal: number }
  >();
  for (const r of rows) {
    const existing = byOutletMap.get(r.outletId);
    if (existing) {
      existing.qty += r.qty;
      existing.subtotal += r.subtotal;
    } else {
      byOutletMap.set(r.outletId, {
        outletId: r.outletId,
        outletName: r.outletName,
        qty: r.qty,
        subtotal: r.subtotal,
      });
    }
  }
  const byOutlet = [...byOutletMap.values()].sort((a, b) => b.qty - a.qty);

  return {
    item: { id: item.id, code: item.code, name: item.name, itemGroup: item.itemGroup, branch: item.branch },
    filters: { from: from?.toISOString() ?? null, to: to?.toISOString() ?? null },
    totals: {
      qty: totals._sum.qty ?? 0,
      subtotal: Number(totals._sum.subtotal ?? 0),
      labaRugi: Number(totals._sum.labaRugi ?? 0),
      transactionCount: totals._count._all,
      outletCount: byOutlet.length,
    },
    byOutlet,
    rows,
  };
}
