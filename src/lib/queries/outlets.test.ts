import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    sale: {
      groupBy: vi.fn(),
      aggregate: vi.fn(),
    },
    outlet: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
    item: {
      findMany: vi.fn(),
    },
    employee: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock("../prisma", () => ({
  prisma: mockPrisma,
}));

import { getOutletDetail, getOutletSummary, parseItemIdsParam } from "./outlets";
import { searchItems } from "./items";

describe("parseItemIdsParam", () => {
  it("parses comma-separated positive integers and deduplicates", () => {
    expect(parseItemIdsParam("12, 45, 12, abc, -3, 0, 78")).toEqual([12, 45, 78]);
    expect(parseItemIdsParam("")).toBeUndefined();
    expect(parseItemIdsParam("abc,0,-1")).toBeUndefined();
    expect(parseItemIdsParam(undefined)).toBeUndefined();
  });
});

describe("getOutletSummary multi-item filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters by multiple itemIds using Prisma IN clause and returns outlet matrix", async () => {
    mockPrisma.sale.groupBy.mockResolvedValueOnce([
      {
        outletId: 1,
        _sum: { qty: 15, subtotal: 300_000, labaRugi: 75_000 },
        _count: { _all: 9 },
      },
      {
        outletId: 2,
        _sum: { qty: 20, subtotal: 500_000, labaRugi: 120_000 },
        _count: { _all: 14 },
      },
    ]);
    mockPrisma.outlet.findMany.mockResolvedValueOnce([
      { id: 1, name: "ALFA 1 CELL" },
      { id: 2, name: "PD 2 PADASUKA" },
    ]);

    const rows = await getOutletSummary({ itemIds: [10, 20, 30] });

    expect(mockPrisma.sale.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          itemId: { in: [10, 20, 30] },
        }),
      }),
    );
    expect(rows).toEqual([
      {
        id: 2,
        name: "PD 2 PADASUKA",
        qty: 20,
        subtotal: 500_000,
        labaRugi: 120_000,
        transactionCount: 14,
      },
      {
        id: 1,
        name: "ALFA 1 CELL",
        qty: 15,
        subtotal: 300_000,
        labaRugi: 75_000,
        transactionCount: 9,
      },
    ]);
  });

  it("uses scalar itemId when a single item is passed", async () => {
    mockPrisma.sale.groupBy.mockResolvedValueOnce([]);
    mockPrisma.outlet.findMany.mockResolvedValueOnce([]);

    await getOutletSummary({ itemId: 42 });

    expect(mockPrisma.sale.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          itemId: 42,
        }),
      }),
    );
  });
});

describe("getOutletDetail multi-item filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("passes itemIds IN clause into outlet detail queries", async () => {
    mockPrisma.outlet.findUnique.mockResolvedValueOnce({ id: 5, name: "ALFA 5" });
    mockPrisma.sale.aggregate.mockResolvedValueOnce({
      _sum: { qty: 4, subtotal: 100_000, labaRugi: 20_000 },
      _count: { _all: 3 },
    });
    mockPrisma.sale.groupBy
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    mockPrisma.item.findMany.mockResolvedValueOnce([]);
    mockPrisma.employee.findMany.mockResolvedValueOnce([]);

    const detail = await getOutletDetail(5, { itemIds: [101, 202] });

    expect(detail?.outlet.name).toBe("ALFA 5");
    expect(mockPrisma.sale.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          outletId: 5,
          itemId: { in: [101, 202] },
        }),
      }),
    );
  });
});

describe("searchItems branch filter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters by branch when BANDUNG or CIMAHI is passed, and omits branch for all", async () => {
    mockPrisma.item.findMany.mockResolvedValue([]);

    await searchItems("ufone", 50, "BANDUNG");
    expect(mockPrisma.item.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isHidden: false, branch: "BANDUNG" }),
      }),
    );

    await searchItems("ufone", 50, "CIMAHI");
    expect(mockPrisma.item.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isHidden: false, branch: "CIMAHI" }),
      }),
    );

    await searchItems("", 50);
    const lastWhere = mockPrisma.item.findMany.mock.calls.at(-1)?.[0]?.where;
    expect(lastWhere).toEqual({ isHidden: false });
  });
});
