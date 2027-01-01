import { Link, useLocation, useNavigate } from "react-router-dom";
import { ThemeToggle } from "./ThemeToggle";
import { useAuth } from "../context/AuthContext";
import { useMenuVisibility } from "../context/MenuVisibilityContext";
import type { FeatureKey } from "../lib/features";

const TITLES: { prefix: string; label: string; section?: string }[] = [
  { prefix: "/cimahi/dashboard", label: "Ringkasan Penjualan Cimahi", section: "Cimahi" },
  { prefix: "/cimahi/target", label: "Target Harian Cimahi", section: "Cimahi" },
  { prefix: "/cimahi/points", label: "Poin Penjualan Cimahi", section: "Cimahi" },
  { prefix: "/dashboard", label: "Ringkasan Penjualan", section: "Dashboard" },
  { prefix: "/target", label: "Target Harian", section: "Laporan" },
  { prefix: "/points", label: "Poin Penjualan", section: "Insentif" },
  { prefix: "/items/categories", label: "Kategori Item", section: "Master Data" },
  { prefix: "/items", label: "Item & SKU", section: "Master Data" },
  { prefix: "/outlets", label: "Performa Outlet", section: "Cabang" },
  { prefix: "/employees", label: "Performa Pegawai", section: "Staff" },
  { prefix: "/transactions", label: "Data Penjualan", section: "Audit" },
  { prefix: "/purchases", label: "Pembelian & Suplier", section: "Inventori" },
  { prefix: "/analisa-data", label: "Analisa Data", section: "Audit" },
  { prefix: "/import", label: "Manajemen Import Data", section: "Sistem" },
  { prefix: "/log", label: "Log Aktivitas", section: "Sistem" },
  { prefix: "/settings", label: "Pusat Pengaturan", section: "Sistem" },
  { prefix: "/akun", label: "Pengaturan Akun", section: "Akun" },
];

const MOBILE_LINKS: { href: string; label: string; feature?: FeatureKey; masterOnly?: boolean }[] = [
  { href: "/dashboard", label: "Dashboard", feature: "dashboard" },
  { href: "/target", label: "Target", feature: "target_bandung" },
  { href: "/points", label: "Poin", feature: "points" },
  { href: "/items", label: "Item", feature: "items" },
  { href: "/outlets", label: "Outlet", feature: "outlets" },
  { href: "/employees", label: "Pegawai", feature: "employees" },
  { href: "/transactions", label: "Data", feature: "transactions" },
  { href: "/purchases", label: "Pembelian", feature: "purchases" },
  { href: "/analisa-data", label: "Analisa", feature: "data_explorer" },
  { href: "/import", label: "Import", feature: "import" },
  { href: "/log", label: "Log", feature: "activity_log" },
  { href: "/settings", label: "Pengaturan", masterOnly: true },
];

export function Topbar() {
  const location = useLocation();
  const pathname = location.pathname;
  const navigate = useNavigate();
  const { username, role, canAccess, logout } = useAuth();
  const { isHidden } = useMenuVisibility();

  const current = TITLES.find((t) => pathname.startsWith(t.prefix)) ?? {
    label: "AnalisaBEe",
    section: "Analisa",
  };

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <header className="sticky top-2 md:top-3.5 z-30 mx-2.5 mt-2 md:mx-0 md:mt-0 rounded-[22px] liquid-glass-chrome">
      <div className="h-13 flex items-center justify-between px-3.5 md:px-5 gap-3">
        {/* Left: Breadcrumbs / Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <Link to="/dashboard" className="md:hidden flex items-center gap-2 mr-1">
            <div className="w-7 h-7 rounded-[9px] app-icon-glass text-white grid place-items-center text-[10px] font-bold">
              BE
            </div>
          </Link>
          <div className="flex items-center gap-1.5 text-xs text-muted min-w-0">
            <span className="hidden sm:inline font-medium text-muted/85">{current.section}</span>
            <span className="hidden sm:inline text-muted/50">›</span>
            <h1 className="text-sm font-semibold text-foreground truncate tracking-[-0.02em]">
              {current.label}
            </h1>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <Link
            to="/akun"
            className={`inline-flex items-center gap-1.5 text-xs font-medium rounded-full px-3 py-1.5 transition-all ${
              pathname.startsWith("/akun")
                ? "btn-liquid-primary font-semibold"
                : "liquid-glass-pill text-foreground/90 hover:text-foreground"
            }`}
            title="Pengaturan Akun & Ubah Kata Sandi"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={pathname.startsWith("/akun") ? "text-white" : "text-muted"}
            >
              <circle cx="7.5" cy="15.5" r="4.5" />
              <path d="m21 2-9.6 9.6" />
              <path d="m15.5 7.5 3 3L22 7l-3-3" />
            </svg>
            <span className="truncate max-w-28">{username ?? "Akun"}</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground liquid-glass-pill rounded-full px-3 py-1.5 transition-all"
            title="Keluar dari akun"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </div>

      {/* Mobile Horizontal Navigation Tabs */}
      <nav className="md:hidden flex gap-1.5 overflow-x-auto px-3 pb-2.5 pt-1 no-scrollbar border-t border-border/50">
        {MOBILE_LINKS.filter((l) => {
          if (l.masterOnly && role !== "master") return false;
          if (l.feature && !canAccess(l.feature)) return false;
          if (isHidden(l.href)) return false;
          return true;
        }).map((l) => {
          const active =
            l.href === "/dashboard"
              ? pathname === "/dashboard" || pathname === "/"
              : pathname.startsWith(l.href);
          return (
            <Link
              key={l.href}
              to={l.href}
              className={`px-3 py-1 rounded-full text-xs whitespace-nowrap transition-all ${
                active
                  ? "btn-liquid-primary font-semibold"
                  : "text-muted hover:bg-surface-hover hover:text-foreground font-medium"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
