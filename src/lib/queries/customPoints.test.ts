import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockGetLeaderboard, mockGetPointPeriodSetting, mockGetAttentionLeaderboard } = vi.hoisted(() => ({
  mockGetLeaderboard: vi.fn(),
  mockGetPointPeriodSetting: vi.fn(),
  mockGetAttentionLeaderboard: vi.fn(),
}));

vi.mock("./points", () => ({
  getLeaderboard: mockGetLeaderboard,
  getPointPeriodSetting: mockGetPointPeriodSetting,
}));

vi.mock("./attentionPoints", () => ({
  getAttentionLeaderboard: mockGetAttentionLeaderboard,
}));

import { getCustomCombinedLeaderboard, parseCustomPointSources } from "./customPoints";

describe("parseCustomPointSources", () => {
  it("parses valid sources, deduplicates, and preserves canonical order", () => {
    expect(parseCustomPointSources("atensi, tg, aksesoris, atensi, unknown")).toEqual([
      "AKSESORIS",
      "TG",
      "ATENSI",
    ]);
    expect(parseCustomPointSources("")).toEqual([]);
    expect(parseCustomPointSources(undefined)).toEqual([]);
  });
});

describe("getCustomCombinedLeaderboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPointPeriodSetting.mockResolvedValue({
      periodStartDay: 29,
      pointRupiahRate: 1000,
    });
  });

  it("merges selected point sources per employee and sorts descending by totalPoints", async () => {
    mockGetLeaderboard.mockImplementation(async (_from, _to, _branch, category) => {
      if (category === "AKSESORIS") {
        return {
          rows: [
            { employeeId: 1, employeeName: "ANDI", totalPoints: 30, pointItemsQty: 10 },
            { employeeId: 2, employeeName: "BUDI", totalPoints: 15, pointItemsQty: 5 },
          ],
          from: "2026-11-29T00:00:00.000Z",
          to: "2026-12-28T00:00:00.000Z",
        };
      }
      if (category === "TG") {
        return {
          rows: [{ employeeId: 2, employeeName: "BUDI", totalPoints: 20, pointItemsQty: 4 }],
          from: "2026-11-29T00:00:00.000Z",
          to: "2026-12-28T00:00:00.000Z",
        };
      }
      return { rows: [], from: "", to: "" };
    });

    mockGetAttentionLeaderboard.mockResolvedValueOnce({
      rows: [
        {
          employeeId: 2,
          employeeName: "BUDI",
          outlet: "ALFA 1",
          homeBranch: "BANDUNG",
          totalPoints: 25,
          totalQty: 5,
          entryCount: 2,
        },
        {
          employeeId: 3,
          employeeName: "CITRA",
          outlet: "ALFA 2",
          homeBranch: "BANDUNG",
          totalPoints: 40,
          totalQty: 8,
          entryCount: 3,
        },
      ],
      unassignedCount: 0,
      from: "2026-11-29T00:00:00.000Z",
      to: "2026-12-28T00:00:00.000Z",
    });

    const from = new Date("2026-11-29T00:00:00.000Z");
    const to = new Date("2026-12-28T00:00:00.000Z");
    const result = await getCustomCombinedLeaderboard(from, to, ["AKSESORIS", "TG", "ATENSI"], "BANDUNG");

    expect(result.pointRate).toBe(1000);
    expect(result.sources).toEqual(["AKSESORIS", "TG", "ATENSI"]);
    expect(result.rows).toEqual([
      {
        employeeId: 2,
        employeeName: "BUDI",
        breakdown: { AKSESORIS: 15, TG: 20, ATENSI: 25 },
        qtyBreakdown: { AKSESORIS: 5, TG: 4, ATENSI: 5 },
        totalPoints: 60,
        totalQty: 14,
      },
      {
        employeeId: 3,
        employeeName: "CITRA",
        breakdown: { ATENSI: 40 },
        qtyBreakdown: { ATENSI: 8 },
        totalPoints: 40,
        totalQty: 8,
      },
      {
        employeeId: 1,
        employeeName: "ANDI",
        breakdown: { AKSESORIS: 30 },
        qtyBreakdown: { AKSESORIS: 10 },
        totalPoints: 30,
        totalQty: 10,
      },
    ]);
  });

  it("returns empty rows when no sources are selected", async () => {
    const from = new Date("2026-11-29T00:00:00.000Z");
    const to = new Date("2026-12-28T00:00:00.000Z");
    const result = await getCustomCombinedLeaderboard(from, to, [], "BANDUNG");

    expect(result.rows).toEqual([]);
    expect(mockGetLeaderboard).not.toHaveBeenCalled();
    expect(mockGetAttentionLeaderboard).not.toHaveBeenCalled();
  });
});
