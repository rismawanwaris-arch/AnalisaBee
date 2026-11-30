import { useQuery } from "@tanstack/react-query";

interface PointsSettings {
  periodStartDay: number;
  pointTargetDaily: number;
  pointTargetWeekly: number;
  pointTargetMonthly: number;
  pointTargetTGDaily: number;
  pointTargetTGWeekly: number;
  pointTargetTGMonthly: number;
  pointDefaultTG: number;
  pointRupiahRate: number;
}

/** GET /api/points/settings, cached via React Query (30s staleTime, see
 *  App.tsx) — the server itself also sends `Cache-Control: private,
 *  max-age=30` on this endpoint, so the two layer nicely: this hook avoids a
 *  duplicate fetch when several components on the same page ask for it, and
 *  the HTTP cache backs up a fresh page load.
 *
 *  The settings themselves (cut-off day, rate, targets) are shared across
 *  both cabang — `branch` and `category` are forwarded so a scoped custom role
 *  (e.g. holding `points_sp` or `points_cimahi`, not `points`) isn't blocked
 *  from reading it. */
export function usePointsSettings(
  branch?: "BANDUNG" | "CIMAHI",
  category?: "PETSHOP" | "AKSESORIS" | "SP_VOUCHER" | "TG",
) {
  return useQuery({
    queryKey: ["points-settings", branch ?? "default", category ?? "all"],
    queryFn: async (): Promise<PointsSettings> => {
      const search = new URLSearchParams();
      if (branch) search.set("branch", branch);
      if (category) search.set("category", category);
      const qs = search.toString();
      const res = await fetch(`/api/points/settings${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw new Error("Gagal memuat pengaturan poin.");
      return res.json();
    },
  });
}
