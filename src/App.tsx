import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "./context/AuthContext";
import { PeriodProvider } from "./context/PeriodContext";
import { MenuVisibilityProvider } from "./context/MenuVisibilityContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppLayout } from "./components/AppLayout";
import { LoginPage } from "./pages/LoginPage";

const ForgotPasswordPage = lazy(() =>
  import("./pages/ForgotPasswordPage").then((m) => ({ default: m.ForgotPasswordPage }))
);
const AccountPage = lazy(() =>
  import("./pages/AccountPage").then((m) => ({ default: m.AccountPage }))
);

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const TargetLayout = lazy(() => import("./pages/target/TargetLayout").then((m) => ({ default: m.TargetLayout })));
const TargetReportPage = lazy(() => import("./pages/target/TargetReportPage").then((m) => ({ default: m.TargetReportPage })));
const AnalitikPage = lazy(() => import("./pages/target/AnalitikPage").then((m) => ({ default: m.AnalitikPage })));
const JamOperasionalPage = lazy(() => import("./pages/target/JamOperasionalPage").then((m) => ({ default: m.JamOperasionalPage })));
const PointsLayout = lazy(() => import("./pages/points/PointsLayout").then((m) => ({ default: m.PointsLayout })));
const PointsLeaderboardPage = lazy(() => import("./pages/points/PointsLeaderboardPage").then((m) => ({ default: m.PointsLeaderboardPage })));
const AttentionPointsPage = lazy(() => import("./pages/points/AttentionPointsPage").then((m) => ({ default: m.AttentionPointsPage })));
const CustomPointsPage = lazy(() => import("./pages/points/CustomPointsPage").then((m) => ({ default: m.CustomPointsPage })));
const ItemsPage = lazy(() => import("./pages/items/ItemsPage").then((m) => ({ default: m.ItemsPage })));
const ItemsByCategoryPage = lazy(() => import("./pages/items/ItemsByCategoryPage").then((m) => ({ default: m.ItemsByCategoryPage })));
const OutletsPage = lazy(() => import("./pages/outlets/OutletsPage").then((m) => ({ default: m.OutletsPage })));
const OutletDetailPage = lazy(() => import("./pages/outlets/OutletDetailPage").then((m) => ({ default: m.OutletDetailPage })));
const EmployeesPage = lazy(() => import("./pages/employees/EmployeesPage").then((m) => ({ default: m.EmployeesPage })));
const EmployeeDetailPage = lazy(() => import("./pages/employees/EmployeeDetailPage").then((m) => ({ default: m.EmployeeDetailPage })));
const TransactionsPage = lazy(() => import("./pages/transactions/TransactionsPage").then((m) => ({ default: m.TransactionsPage })));
const DataExplorerPage = lazy(() => import("./pages/dataexplorer/DataExplorerPage").then((m) => ({ default: m.DataExplorerPage })));
const PurchasesPage = lazy(() => import("./pages/purchases/PurchasesPage").then((m) => ({ default: m.PurchasesPage })));
const ImportPage = lazy(() => import("./pages/import/ImportPage").then((m) => ({ default: m.ImportPage })));
const SettingsPage = lazy(() => import("./pages/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const ActivityLogPage = lazy(() => import("./pages/log/ActivityLogPage").then((m) => ({ default: m.ActivityLogPage })));
const CimahiLayout = lazy(() => import("./pages/cimahi/CimahiLayout").then((m) => ({ default: m.CimahiLayout })));
const EmployeePointsDashboardPage = lazy(() =>
  import("./pages/public/EmployeePointsDashboardPage").then((m) => ({ default: m.EmployeePointsDashboardPage }))
);

function PageLoader() {
  return (
    <div className="flex items-center justify-center p-16 text-xs text-muted">
      <div className="liquid-glass-pill rounded-full px-4 py-2 inline-flex items-center gap-2.5">
        <span className="w-2 h-2 rounded-full bg-accent animate-ping" />
        <span className="font-medium text-foreground">Memuat halaman...</span>
      </div>
    </div>
  );
}

// Pilot: React Query is only wired into PointsLeaderboardPage and ItemsPage
// so far (the two most-visited pages, per the user) — see project memory
// before expanding it to more pages. Conservative defaults: a page revisited
// within 30s reuses its cached data instantly instead of refetching, and we
// don't refetch just because the browser tab regained focus.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <PeriodProvider>
          <MenuVisibilityProvider>
            <BrowserRouter>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public Login & Account Recovery Routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/lupa-password" element={<ForgotPasswordPage key="request" initialMode="request" />} />
              <Route path="/reset-password" element={<ForgotPasswordPage key="redeem" initialMode="redeem" />} />

              {/* Public, no-login employee points wallboard — see AGENTS.md-adjacent
                  discussion: Employee and User are unrelated models, so this page
                  intentionally lives outside <AppLayout /> and its auth guard.
                  Split into category boards — /papan-poin keeps its original meaning
                  (Aksesoris) so existing bookmarks/tablets don't silently change. */}
              <Route path="/papan-poin" element={<EmployeePointsDashboardPage branch="BANDUNG" category="AKSESORIS" />} />
              <Route path="/papan-poin/aksesoris" element={<Navigate to="/papan-poin" replace />} />
              <Route path="/papan-poin/tg" element={<EmployeePointsDashboardPage branch="BANDUNG" category="TG" />} />
              <Route path="/papan-poin/petshop" element={<EmployeePointsDashboardPage branch="BANDUNG" category="PETSHOP" />} />
              <Route path="/papan-poin/sp" element={<EmployeePointsDashboardPage branch="BANDUNG" category="SP_VOUCHER" />} />
              <Route path="/papan-poin/atensi" element={<EmployeePointsDashboardPage branch="BANDUNG" category="ATENSI" />} />

              {/* Public Cimahi points wallboards */}
              <Route path="/papan-poin/cimahi" element={<EmployeePointsDashboardPage branch="CIMAHI" category="AKSESORIS" />} />
              <Route path="/papan-poin/cimahi/aksesoris" element={<Navigate to="/papan-poin/cimahi" replace />} />
              <Route path="/papan-poin/cimahi/tg" element={<EmployeePointsDashboardPage branch="CIMAHI" category="TG" />} />
              <Route path="/papan-poin/cimahi/petshop" element={<EmployeePointsDashboardPage branch="CIMAHI" category="PETSHOP" />} />
              <Route path="/papan-poin/cimahi/sp" element={<EmployeePointsDashboardPage branch="CIMAHI" category="SP_VOUCHER" />} />
              <Route path="/papan-poin/cimahi/atensi" element={<EmployeePointsDashboardPage branch="CIMAHI" category="ATENSI" />} />

              {/* Protected Application Routes */}
              <Route element={<AppLayout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />

                {/* Target & Reports Section */}
                <Route path="/target" element={<TargetLayout />}>
                  <Route index element={<TargetReportPage />} />
                  <Route path="analitik" element={<AnalitikPage />} />
                  <Route path="jam-operasional" element={<JamOperasionalPage />} />
                  <Route path="pengaturan" element={<Navigate to="/settings?tab=target" replace />} />
                </Route>

                {/* Points & Incentives Section — Bandung splits into category-scoped
                    leaderboards (Aksesoris / TG / Petshop / SP-Voucher). */}
                <Route path="/points" element={<PointsLayout />}>
                  <Route index element={<PointsLeaderboardPage category="AKSESORIS" />} />
                  <Route path="tg" element={<PointsLeaderboardPage category="TG" />} />
                  <Route path="petshop" element={<PointsLeaderboardPage category="PETSHOP" />} />
                  <Route path="sp" element={<PointsLeaderboardPage category="SP_VOUCHER" />} />
                  <Route path="atensi" element={<AttentionPointsPage branch="BANDUNG" />} />
                  <Route path="gabungan" element={<CustomPointsPage branch="BANDUNG" />} />
                  <Route path="pengaturan" element={<Navigate to="/settings?tab=points" replace />} />
                </Route>

                {/* Dimension & Analysis Sections */}
                <Route path="/items" element={<ItemsPage />} />
                <Route path="/items/categories" element={<ItemsByCategoryPage />} />
                <Route path="/outlets" element={<OutletsPage />} />
                <Route path="/outlets/:id" element={<OutletDetailPage />} />
                <Route path="/employees" element={<EmployeesPage />} />
                <Route path="/employees/:id" element={<EmployeeDetailPage />} />
                <Route path="/transactions" element={<TransactionsPage />} />
                <Route path="/purchases" element={<PurchasesPage />} />
                <Route path="/analisa-data" element={<DataExplorerPage />} />
                <Route path="/import" element={<ImportPage />} />

                {/* Cimahi Branch */}
                <Route path="/cimahi/dashboard" element={<DashboardPage branch="CIMAHI" />} />
                <Route path="/cimahi" element={<CimahiLayout />}>
                  <Route index element={<Navigate to="/cimahi/target" replace />} />
                  <Route path="target" element={<TargetReportPage branch="CIMAHI" />} />
                  <Route path="target/analitik" element={<AnalitikPage branch="CIMAHI" />} />
                  <Route path="target/jam-operasional" element={<JamOperasionalPage branch="CIMAHI" />} />
                </Route>
                <Route path="/cimahi/points" element={<PointsLayout branch="CIMAHI" />}>
                  <Route index element={<PointsLeaderboardPage branch="CIMAHI" category="AKSESORIS" />} />
                  <Route path="tg" element={<PointsLeaderboardPage branch="CIMAHI" category="TG" />} />
                  <Route path="petshop" element={<PointsLeaderboardPage branch="CIMAHI" category="PETSHOP" />} />
                  <Route path="sp" element={<PointsLeaderboardPage branch="CIMAHI" category="SP_VOUCHER" />} />
                  <Route path="atensi" element={<AttentionPointsPage branch="CIMAHI" />} />
                  <Route path="gabungan" element={<CustomPointsPage branch="CIMAHI" />} />
                  <Route path="pengaturan" element={<Navigate to="/settings?tab=points" replace />} />
                </Route>

                {/* Activity Log */}
                <Route path="/log" element={<ActivityLogPage />} />

                {/* Self-service Account & Password Settings (any logged-in user) */}
                <Route path="/akun" element={<AccountPage />} />

                {/* Centralized Settings (master only — guard in AppLayout) */}
                <Route path="/settings" element={<SettingsPage />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
          </MenuVisibilityProvider>
        </PeriodProvider>
      </AuthProvider>
    </ThemeProvider>
    </QueryClientProvider>
  );
}
