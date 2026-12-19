// ==========================================
// EMPLOYEES
// ==========================================
import { Router } from "express";
import { prisma } from "../../lib/prisma";
import { getEmployeeList, getEmployeeDetail, getEmployeeSummary } from "../../lib/queries/employees";
import { parseItemIdsParam } from "../../lib/queries/outlets";
import { resolveUserPermissions, hasFeature } from "../../lib/permissions";
import { requireAuth, requireFeature, requireMaster, cacheBriefly, parseDateParam, logActivity, sendError } from "../middleware";

export const employeesRouter = Router();

employeesRouter.get("/api/employees", requireAuth, cacheBriefly(30), async (req, res) => {
  try {
    const includeHidden =
      req.userRole === "master" &&
      (req.query.includeHidden === "true" || req.query.includeHidden === "1");
    const perms = await resolveUserPermissions(req.session!);
    if (hasFeature(perms, "employees")) {
      const list = await getEmployeeList(includeHidden);
      return res.json(list);
    }
    const basic = await prisma.employee.findMany({
      where: { isHidden: false },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    return res.json(basic);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat daftar pegawai.");
  }
});

employeesRouter.get("/api/employees/summary", requireFeature("employees"), async (req, res) => {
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
    const outletId = req.query.outletId ? Number(req.query.outletId) : undefined;
    const subtotalMin = req.query.subtotalMin ? Number(req.query.subtotalMin) : undefined;
    const subtotalMax = req.query.subtotalMax ? Number(req.query.subtotalMax) : undefined;
    const itemGroup = typeof req.query.itemGroup === "string" && req.query.itemGroup ? req.query.itemGroup : undefined;
    const brand = typeof req.query.brand === "string" && req.query.brand ? req.query.brand : undefined;
    const itemKeyword = typeof req.query.itemKeyword === "string" && req.query.itemKeyword.trim()
      ? req.query.itemKeyword.trim()
      : undefined;
    const rows = await getEmployeeSummary({ from, to, itemId, itemIds, outletId, subtotalMin, subtotalMax, itemGroup, brand, itemKeyword });
    return res.json(rows);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat performa pegawai.");
  }
});

employeesRouter.put("/api/employees/:id/visibility", requireMaster, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "ID tidak valid" });
    const { isHidden } = req.body;
    const updated = await prisma.employee.update({
      where: { id },
      data: { isHidden: Boolean(isHidden) },
      select: { id: true, name: true, isHidden: true },
    });
    await logActivity(req, "EMPLOYEE_VISIBILITY", `${updated.name} → ${isHidden ? "disembunyikan" : "ditampilkan"}`);
    return res.json(updated);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memperbarui visibilitas pegawai.");
  }
});

employeesRouter.get("/api/employees/:id", requireFeature("employees"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "ID tidak valid" });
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
    const outletId = req.query.outletId ? Number(req.query.outletId) : undefined;
    const itemGroup = typeof req.query.itemGroup === "string" && req.query.itemGroup ? req.query.itemGroup : undefined;
    const brand = typeof req.query.brand === "string" && req.query.brand ? req.query.brand : undefined;
    const itemKeyword = typeof req.query.itemKeyword === "string" && req.query.itemKeyword.trim()
      ? req.query.itemKeyword.trim()
      : undefined;
    const detail = await getEmployeeDetail(id, { from, to, itemId, itemIds, outletId, itemGroup, brand, itemKeyword });
    if (!detail) return res.status(404).json({ error: "Pegawai tidak ditemukan" });
    return res.json(detail);
  } catch (err) {
    return sendError(res, 500, err, "Gagal memuat detail pegawai.");
  }
});
