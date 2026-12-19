import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    sale: {
      groupBy: vi.fn(),
      aggregate: vi.fn(),
    },
    employee: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    item: {
      findMany: vi.fn(),
    },
    outlet: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
}));

import { getEmployeeDetail, getEmployeeSummary } from "./employees";

describe("getEmployeeSummary multi-item filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters by multiple itemIds using Prisma IN clause and returns employee matrix", async () => {
    mockPrisma.sale.groupBy.mockResolvedValueOnce([
      {
        employeeId: 11,
        _sum: { qty: 12, subtotal: 240_000, labaRugi: 60_000 },
        _count: { _all: 6 },
      },
      {
        employeeId: 12,
        _sum: { qty: 25, subtotal: 600_000, labaRugi: 150_000 },
        _count: { _all: 10 },
      },
    ]);
    mockPrisma.employee.findMany.mockResolvedValueOnce([
      { id: 11, name: "ANDI" },
      { id: 12, name: "BUDI" },
    ]);

    const rows = await getEmployeeSummary({ itemIds: [101, 202, 303] });

    expect(mockPrisma.sale.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          itemId: { in: [101, 202, 303] },
        }),
      }),
    );
    expect(rows).toEqual([
      {
        id: 12,
        name: "BUDI",
        qty: 25,
        subtotal: 600_000,
        labaRugi: 150_000,
        transactionCount: 10,
      },
      {
        id: 11,
        name: "ANDI",
        qty: 12,
        subtotal: 240_000,
        labaRugi: 60_000,
        transactionCount: 6,
      },
    ]);
  });

  it("uses scalar itemId when single itemId is provided", async () => {
    mockPrisma.sale.groupBy.mockResolvedValueOnce([]);
    mockPrisma.employee.findMany.mockResolvedValueOnce([]);

    await getEmployeeSummary({ itemIds: [55] });

    expect(mockPrisma.sale.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          itemId: 55,
        }),
      }),
    );
  });
});

describe("getEmployeeDetail multi-item filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes itemIds IN clause to sale queries", async () => {
    mockPrisma.employee.findUnique.mockResolvedValueOnce({ id: 11, name: "ANDI", isHidden: false });
    mockPrisma.sale.aggregate.mockResolvedValueOnce({
      _sum: { qty: 10, subtotal: 200_000, labaRugi: 50_000 },
      _count: { _all: 4 },
    });
    mockPrisma.sale.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockPrisma.item.findMany.mockResolvedValueOnce([]);
    mockPrisma.outlet.findMany.mockResolvedValueOnce([]);

    const detail = await getEmployeeDetail(11, { itemIds: [101, 202] });

    expect(detail).not.toBeNull();
    expect(mockPrisma.sale.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          employeeId: 11,
          itemId: { in: [101, 202] },
        }),
      }),
    );
  });
});
