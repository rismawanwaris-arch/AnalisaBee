// ==========================================
// OUTLETS
// ==========================================
import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { getOutletList, getOutletDetail, getOutletSummary, parseItemIdsParam } from "../../lib/queries/outlets";
import { resolveUserPermissions, hasFeature } from "../../lib/permissions";
import { requireAuth, requireFeature, requireMaster, cacheBriefly, parseDateParam, logActivity, sendError } from "../middleware";

export const outletsRouter = Router();

// Not feature-gated: shared outlet-name reference used as a filter dropdown
// by several pages. Users without "outlets" permission only receive id/name/branch
// (no revenue/profit sums) and cannot view hidden outlets.
outletsRouter.get("/api/outlets", requireAuth, cacheBriefly(30), async (req, res) => {
  try {
    const includeHidden =
      req.userRole === "master" &&
      (req.query.includeHidden === "true" || req.query.includeHidden === "1");
    const branch = req.query.branch === "CIMAHI" || req.query.branch === "BANDUNG" ? req.query.branch : undefined;
    const perms = await resolveUserPermissions(req.session!);
    if (hasFeature(perms, "outlets")) {
      const list = await getOutletList(includeHidden, branch);
      return res.json(list);
    }
    const basic = await prisma.outlet.findMany({
      where: { isHidden: false, ...(branch ? { branch } : {}) },
      select: { id: true, name: true, branch: true },
      orderBy: { name: "asc" },
    });
    return res.json(basic);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat daftar outlet.");
  }
});

outletsRouter.get("/api/outlets/summary", requireFeature("outlets"), async (req, res) => {
  try {
    const isAll = req.query.all === "1" || req.query.all === "true";
    let from = parseDateParam(req.query.from);
    let to = parseDateParam(req.query.to);
    if (!from && !to && !isAll) {
      const now = new Date();
      from = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
      to = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0));
    }
    const itemId = req.query.itemId ? Number(req.query.itemId) : undefined;
    const itemIds = parseItemIdsParam(req.query.itemIds);
    const employeeId = req.query.employeeId ? Number(req.query.employeeId) : undefined;
    const subtotalMin = req.query.subtotalMin ? Number(req.query.subtotalMin) : undefined;
    const subtotalMax = req.query.subtotalMax ? Number(req.query.subtotalMax) : undefined;
    const itemGroup = typeof req.query.itemGroup === "string" && req.query.itemGroup ? req.query.itemGroup : undefined;
    const brand = typeof req.query.brand === "string" && req.query.brand ? req.query.brand : undefined;
    const itemKeyword = typeof req.query.itemKeyword === "string" && req.query.itemKeyword.trim()
      ? req.query.itemKeyword.trim()
      : undefined;
    const rows = await getOutletSummary({ from, to, itemId, itemIds, employeeId, subtotalMin, subtotalMax, itemGroup, brand, itemKeyword });
    return res.json(rows);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat performa outlet.");
  }
});

outletsRouter.put("/api/outlets/:id/branch", requireMaster, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "ID tidak valid" });
    const { branch } = req.body;
    if (branch !== "BANDUNG" && branch !== "CIMAHI") {
      return res.status(400).json({ error: "branch harus BANDUNG atau CIMAHI" });
    }
    const updated = await prisma.outlet.update({
      where: { id },
      data: { branch },
      select: { id: true, name: true, branch: true },
    });
    return res.json(updated);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memperbarui cabang outlet.");
  }
});

outletsRouter.put("/api/outlets/:id/visibility", requireMaster, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "ID tidak valid" });
    const { isHidden } = req.body;
    const updated = await prisma.outlet.update({
      where: { id },
      data: { isHidden: Boolean(isHidden) },
      select: { id: true, name: true, isHidden: true },
    });
    await logActivity(req, "OUTLET_VISIBILITY", `${updated.name} → ${isHidden ? "disembunyikan" : "ditampilkan"}`);
    return res.json(updated);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memperbarui visibilitas outlet.");
  }
});

outletsRouter.get("/api/outlets/:id", requireFeature("outlets"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "ID tidak valid" });
    const q = req.query;
    const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    const isAll = q.all === "1" || q.all === "true";
    let from = parseDateParam(q.from);
    let to = parseDateParam(q.to);
    if (!from && !to && !isAll) {
      const now = new Date();
      from = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
      to = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0));
    }
    const detail = await getOutletDetail(id, {
      from,
      to,
      itemId: q.itemId ? Number(q.itemId) : undefined,
      itemIds: parseItemIdsParam(q.itemIds),
      employeeId: q.employeeId ? Number(q.employeeId) : undefined,
      itemGroup: str(q.itemGroup),
      brand: str(q.brand),
      itemKeyword: str(q.itemKeyword),
    });
    if (!detail) return res.status(404).json({ error: "Outlet tidak ditemukan" });
    return res.json(detail);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat detail outlet.");
  }
});
