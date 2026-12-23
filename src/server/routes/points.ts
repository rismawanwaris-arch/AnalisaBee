// ==========================================
// POINTS & INCENTIVES (internal) — leaderboard, per-employee breakdown, Excel
// export, and the master-only point-rule/exclusion management used by the
// Settings page. The public no-login wallboard lives in routes/publicPoints.ts.
// ==========================================
import { Router, type Request, type Response } from "express";
import { prisma } from "../../lib/prisma";
import {
  getLeaderboard,
  getLeaderboardExport,
  getEmployeePointBreakdown,
  getPointPeriodSetting,
  setPointPeriodSetting,
  computeMonthPeriod,
  listItemPointRules,
  upsertItemPointRule,
  bulkUpsertItemPointRules,
  deleteItemPointRule,
  deduplicateItemPointRules,
  listGroupPointDefaults,
  upsertGroupPointDefault,
  deleteGroupPointDefault,
  listItemPointExclusions,
  addItemPointExclusion,
  removeItemPointExclusion,
  listExcludedEmployees,
  excludeEmployee,
  includeEmployee,
  type PointTargetUpdate,
  type PointsCategory,
} from "../../lib/queries/points";
import { type FeatureKey } from "../../lib/features";
import { hasFeature, resolveUserPermissions } from "../../lib/permissions";
import {
  CUSTOM_POINT_SOURCES,
  getCustomCombinedLeaderboard,
  parseCustomPointSources,
  type CustomPointSource,
} from "../../lib/queries/customPoints";
import type { ReportCategory } from "@/generated/prisma/client";
import { requireAuth, requireFeature, requireMaster, cacheBriefly, parseDateParam, logActivity, sendError } from "../middleware";
import { upload, validateExcelUpload } from "../uploads";
import * as XLSX from "xlsx";
import { parseExcelPointRows } from "../../lib/parsePointExcel";

export const pointsRouter = Router();

// Both the leaderboard and its per-employee breakdown accept either an explicit
// from/to range or a year+month that's resolved against the configurable cycle
// start day. Shared here so all three point endpoints agree.
async function resolvePointPeriod(req: Request): Promise<{ from: Date; to: Date }> {
  const fromParam = parseDateParam(req.query.from);
  const toParam = parseDateParam(req.query.to);
  if (fromParam && toParam) return { from: fromParam, to: toParam };
  const rawYear = req.query.year ? Number(req.query.year) : new Date().getFullYear();
  const rawMonth = req.query.month ? Number(req.query.month) : new Date().getMonth() + 1;
  const year = Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : new Date().getFullYear();
  const month = Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : new Date().getMonth() + 1;
  const { periodStartDay } = await getPointPeriodSetting();
  return computeMonthPeriod(year, month, periodStartDay);
}

// Points settings (period cut-off, rate, targets) stay shared across both
// cabang — only the leaderboard DATA is scoped by branch, not the incentive
// policy itself. The resolver also branches on `?category=` (Bandung only —
// Petshop, Aksesoris and SP/Voucher are separate menus/permissions there;
// Cimahi has no such split yet, so any category on a Cimahi request is
// ignored for gating, though the query itself still honours it if ever sent).
const pointsFeature = (req: Request): FeatureKey => {
  if (req.query.branch === "CIMAHI") {
    if (req.query.category === "TG") return "points_cimahi_tg";
    if (req.query.category === "PETSHOP") return "points_cimahi_petshop";
    if (req.query.category === "SP_VOUCHER") return "points_cimahi_sp";
    return "points_cimahi";
  }
  if (req.query.category === "TG") return "points_tg";
  if (req.query.category === "PETSHOP") return "points_petshop";
  if (req.query.category === "SP_VOUCHER") return "points_sp";
  return "points";
};

// Always resolves to a concrete branch (defaulting to BANDUNG) — the admin
// leaderboard/export/breakdown endpoints must never silently fall back to
// mixing both cabang's sales. The public wallboard endpoint intentionally
// stays company-wide and does NOT use this — see routes/publicPoints.ts.
function parsePointsBranch(req: Request): "BANDUNG" | "CIMAHI" {
  return req.query.branch === "CIMAHI" ? "CIMAHI" : "BANDUNG";
}

// Undefined = no category filter (mixes every category, same as before this
// split existed) — only the Poin Aksesoris / Poin TG / Poin Petshop / Poin SP-Voucher
// pages send one.
function parsePointsCategory(req: Request): PointsCategory | undefined {
  return req.query.category === "PETSHOP" ||
    req.query.category === "AKSESORIS" ||
    req.query.category === "SP_VOUCHER" ||
    req.query.category === "TG"
    ? req.query.category
    : undefined;
}

pointsRouter.get("/api/points/leaderboard", requireFeature(pointsFeature), async (req, res) => {
  try {
    const { from, to } = await resolvePointPeriod(req);
    const data = await getLeaderboard(from, to, parsePointsBranch(req), parsePointsCategory(req));
    return res.json(data);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat papan poin.");
  }
});

const SOURCE_FEATURE_MAP: Record<CustomPointSource, { bandung: FeatureKey; cimahi: FeatureKey }> = {
  AKSESORIS: { bandung: "points", cimahi: "points_cimahi" },
  TG: { bandung: "points_tg", cimahi: "points_cimahi_tg" },
  PETSHOP: { bandung: "points_petshop", cimahi: "points_cimahi_petshop" },
  SP_VOUCHER: { bandung: "points_sp", cimahi: "points_cimahi_sp" },
  ATENSI: { bandung: "points_atensi", cimahi: "points_cimahi_atensi" },
};

pointsRouter.get("/api/points/custom", requireAuth, async (req, res) => {
  try {
    const perms = await resolveUserPermissions(req.session!);
    const rawBranch = req.query.branch;
    const branch: "BANDUNG" | "CIMAHI" | undefined =
      rawBranch === "BANDUNG" || rawBranch === "CIMAHI" ? rawBranch : undefined;

    const allowedSources = CUSTOM_POINT_SOURCES.filter((src) => {
      const f = SOURCE_FEATURE_MAP[src];
      if (branch === "BANDUNG") return hasFeature(perms, f.bandung);
      if (branch === "CIMAHI") return hasFeature(perms, f.cimahi);
      return hasFeature(perms, f.bandung) || hasFeature(perms, f.cimahi);
    });

    if (allowedSources.length === 0) {
      return res.status(403).json({ error: "Anda tidak memiliki akses ke fitur poin." });
    }

    const requestedSources =
      req.query.sources !== undefined
        ? parseCustomPointSources(req.query.sources)
        : allowedSources.filter((s) => s !== "PETSHOP");

    const effectiveSources = requestedSources.filter((s) => allowedSources.includes(s));
    const { from, to } = await resolvePointPeriod(req);
    const data = await getCustomCombinedLeaderboard(from, to, effectiveSources, branch);
    return res.json({ ...data, allowedSources });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat gabungan poin.");
  }
});

// Leaderboard + every employee's item breakdown in one payload — feeds the
// "Export Excel" button on the Poin & Insentif page.
pointsRouter.get("/api/points/leaderboard/export", requireFeature(pointsFeature), async (req, res) => {
  try {
    const { from, to } = await resolvePointPeriod(req);
    const data = await getLeaderboardExport(from, to, parsePointsBranch(req), parsePointsCategory(req));
    return res.json(data);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal mengekspor papan poin.");
  }
});

// Feature-gated (not master-only): the leaderboard page also needs this to
// compute which calendar month the currently-running period belongs to.
pointsRouter.get("/api/points/settings", requireFeature(pointsFeature), cacheBriefly(30), async (req, res) => {
  try {
    const data = await getPointPeriodSetting();
    return res.json(data);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat pengaturan poin.");
  }
});

// Shared by PUT/POST below: pulls periodStartDay + the optional per-period
// point targets out of the request body, validating each as an integer >= 0.
// Returns null (after writing the 400 response itself) on invalid input.
function parsePointSettingsBody(
  req: Request,
  res: Response
): { day: number; targets: PointTargetUpdate } | null {
  const {
    periodStartDay,
    pointTargetDaily,
    pointTargetWeekly,
    pointTargetMonthly,
    pointTargetTGDaily,
    pointTargetTGWeekly,
    pointTargetTGMonthly,
    pointDefaultTG,
    pointRupiahRate,
  } = req.body;
  const day = Number(periodStartDay);
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    res.status(400).json({ error: "Tanggal harus 1-31." });
    return null;
  }
  const targets: PointTargetUpdate = {};
  for (const [key, raw] of [
    ["daily", pointTargetDaily],
    ["weekly", pointTargetWeekly],
    ["monthly", pointTargetMonthly],
    ["tgDaily", pointTargetTGDaily],
    ["tgWeekly", pointTargetTGWeekly],
    ["tgMonthly", pointTargetTGMonthly],
    ["tgDefault", pointDefaultTG],
    ["rupiahRate", pointRupiahRate],
  ] as const) {
    if (raw === undefined) continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) {
      res.status(400).json({ error: "Target poin harus bilangan bulat >= 0." });
      return null;
    }
    targets[key] = n;
  }
  return { day, targets };
}

async function handlePointsSettingsWrite(req: Request, res: Response) {
  try {
    const parsed = parsePointSettingsBody(req, res);
    if (!parsed) return;
    const { day, targets } = parsed;
    await setPointPeriodSetting(day, targets);
    const targetLog = Object.entries(targets)
      .map(([k, v]) => `${k} → ${v}`)
      .join(", ");
    await logActivity(req, "PERIOD_UPDATE", `Tanggal mulai siklus → ${day}${targetLog ? `, target poin (${targetLog})` : ""}`);
    return res.json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memperbarui pengaturan poin.");
  }
}

pointsRouter.put("/api/points/settings", requireMaster, handlePointsSettingsWrite);
pointsRouter.post("/api/points/settings", requireMaster, handlePointsSettingsWrite);

pointsRouter.get("/api/points/employee/:id", requireFeature(pointsFeature), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID tidak valid" });

    const { from, to } = await resolvePointPeriod(req);
    const breakdown = await getEmployeePointBreakdown(
      id,
      from,
      to,
      undefined,
      parsePointsBranch(req),
      parsePointsCategory(req)
    );
    return res.json(breakdown);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat rincian poin pegawai.");
  }
});

// Master-only: the following point-rule/mapping GETs are consumed only by
// the Settings page's management sections, not by the public leaderboard.
pointsRouter.get("/api/points/items", requireMaster, async (req, res) => {
  try {
    const rules = await listItemPointRules();
    return res.json(rules);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat aturan poin item.");
  }
});

pointsRouter.post("/api/points/items", requireMaster, async (req, res) => {
  try {
    const { pattern, points, startDate } = req.body;
    const p = String(pattern || "").trim();
    const pts = Number(points);
    if (!p) return res.status(400).json({ error: "Pola item wajib diisi." });
    if (!Number.isInteger(pts) || pts < 0) {
      return res.status(400).json({ error: "Poin harus integer >= 0." });
    }
    const rule = await upsertItemPointRule(p, pts, startDate);
    await logActivity(req, "ITEM_RULE_ADD", `"${p}" = ${pts} poin${startDate ? ` (mulai ${startDate})` : ""}`);
    return res.json(rule);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menyimpan aturan poin item.");
  }
});

pointsRouter.post("/api/points/items/bulk", requireMaster, async (req, res) => {
  try {
    const { items, startDate } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Daftar item tidak boleh kosong." });
    }
    const validatedItems: Array<{ pattern: string; points: number }> = [];
    for (const item of items) {
      const p = String(item.pattern || "").trim();
      const pts = Number(item.points);
      if (!p || !Number.isInteger(pts) || pts < 0) continue;
      validatedItems.push({ pattern: p, points: pts });
    }
    if (validatedItems.length === 0) {
      return res.status(400).json({ error: "Tidak ada baris item yang valid." });
    }
    const saved = await bulkUpsertItemPointRules(validatedItems, startDate);
    await logActivity(
      req,
      "ITEM_RULE_BULK_ADD",
      `${saved.length} aturan poin diperbarui${startDate ? ` (mulai ${startDate})` : ""}`
    );
    return res.json({ ok: true, count: saved.length });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menyimpan aturan poin massal.");
  }
});

pointsRouter.post(
  "/api/points/items/upload",
  requireMaster,
  upload.single("file"),
  validateExcelUpload,
  async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "File Excel wajib diunggah." });
      const startDate = req.body.startDate ? String(req.body.startDate).trim() : undefined;
      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) {
        return res.status(400).json({ error: "File Excel tidak memiliki lembar kerja (sheet)." });
      }
      const sheet = workbook.Sheets[sheetName];
      const rawRows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      const { items, errors } = parseExcelPointRows(rawRows);
      if (items.length === 0) {
        return res.status(400).json({
          error: "Tidak ada baris data item dan poin yang valid ditemukan dalam file Excel.",
          details: errors.map((e) => `Baris ${e.row}: ${e.reason}`),
        });
      }
      const saved = await bulkUpsertItemPointRules(items, startDate);
      await logActivity(
        req,
        "ITEM_RULE_UPLOAD",
        `${saved.length} aturan poin diimpor dari "${req.file.originalname}"${startDate ? ` (mulai ${startDate})` : ""}`
      );
      return res.json({
        ok: true,
        count: saved.length,
        filename: req.file.originalname,
        errorsCount: errors.length,
        errors,
      });
    } catch (err: unknown) {
      return sendError(res, 500, err, "Gagal memproses file Excel.");
    }
  }
);

pointsRouter.post("/api/points/items/deduplicate", requireMaster, async (req, res) => {
  try {
    const result = await deduplicateItemPointRules();
    if (result.removedCount > 0) {
      await logActivity(
        req,
        "ITEM_RULE_DEDUP",
        `${result.removedCount} baris poin duplikat dibersihkan (${result.mergedPatternsCount} item)`
      );
    }
    return res.json({ ok: true, ...result });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal membersihkan aturan poin duplikat.");
  }
});

pointsRouter.delete("/api/points/items/:id", requireMaster, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID tidak valid." });
  try {
    const allForPattern = req.query.allForPattern === "true";
    await deleteItemPointRule(id, allForPattern);
    await logActivity(req, "ITEM_RULE_DELETE", `id=${id}${allForPattern ? " (semua riwayat)" : ""}`);
    return res.json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menghapus aturan poin item.");
  }
});

pointsRouter.get("/api/points/item-exclusions", requireMaster, async (req, res) => {
  try {
    const list = await listItemPointExclusions();
    return res.json(list);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat daftar pengecualian item.");
  }
});

pointsRouter.post("/api/points/item-exclusions", requireMaster, async (req, res) => {
  try {
    const { pattern } = req.body;
    const p = String(pattern || "").trim();
    if (!p) return res.status(400).json({ error: "Pola item wajib diisi." });
    const excl = await addItemPointExclusion(p);
    await logActivity(req, "ITEM_EXCLUSION_ADD", `"${p}"`);
    return res.json(excl);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menambahkan pengecualian item.");
  }
});

pointsRouter.delete("/api/points/item-exclusions/:id", requireMaster, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID tidak valid." });
  try {
    await removeItemPointExclusion(id);
    await logActivity(req, "ITEM_EXCLUSION_DELETE", `id=${id}`);
    return res.json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menghapus pengecualian item.");
  }
});

pointsRouter.get("/api/points/group-defaults", requireMaster, async (req, res) => {
  try {
    const list = await listGroupPointDefaults();
    return res.json(list);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat poin default grup.");
  }
});

pointsRouter.post("/api/points/group-defaults", requireMaster, async (req, res) => {
  try {
    const { itemGroup, points } = req.body;
    const g = String(itemGroup || "").trim();
    const pts = Number(points);
    if (!g) return res.status(400).json({ error: "Item Group wajib diisi." });
    if (!Number.isInteger(pts) || pts < 0) {
      return res.status(400).json({ error: "Poin harus integer >= 0." });
    }
    const row = await upsertGroupPointDefault(g, pts);
    await logActivity(req, "GROUP_DEFAULT_ADD", `"${g}" = ${pts} poin`);
    return res.json(row);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menyimpan poin default grup.");
  }
});

pointsRouter.delete("/api/points/group-defaults/:id", requireMaster, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID tidak valid." });
  try {
    await deleteGroupPointDefault(id);
    await logActivity(req, "GROUP_DEFAULT_DELETE", `id=${id}`);
    return res.json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal menghapus poin default grup.");
  }
});

pointsRouter.get("/api/points/excluded-employees", requireMaster, async (req, res) => {
  try {
    const list = await listExcludedEmployees();
    return res.json(
      list.map((x) => ({
        id: x.id,
        employeeId: x.employeeId,
        employeeName: x.employee.name,
        reason: x.reason,
      }))
    );
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal memuat daftar pegawai dikecualikan.");
  }
});

pointsRouter.post("/api/points/excluded-employees", requireMaster, async (req, res) => {
  try {
    const { employeeId, reason } = req.body;
    const empId = Number(employeeId);
    if (!Number.isInteger(empId) || empId <= 0) return res.status(400).json({ error: "Pilih pegawai." });
    const row = await excludeEmployee(empId, reason ? String(reason).trim() : undefined);
    const emp = await prisma.employee.findUnique({ where: { id: empId }, select: { name: true } });
    await logActivity(req, "EMPLOYEE_EXCLUSION_ADD", `${emp?.name ?? empId}${reason ? ` (${reason})` : ""}`);
    return res.json(row);
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal mengecualikan pegawai.");
  }
});

pointsRouter.delete("/api/points/excluded-employees/:id", requireMaster, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "ID tidak valid." });
  try {
    await includeEmployee(id);
    await logActivity(req, "EMPLOYEE_EXCLUSION_DELETE", `id=${id}`);
    return res.json({ ok: true });
  } catch (err: unknown) {
    return sendError(res, 500, err, "Gagal mengembalikan pegawai ke papan poin.");
  }
});
