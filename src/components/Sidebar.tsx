import { Link, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { formatNumber } from "@/lib/format";
import type { SystemStatus } from "@/lib/queries/systemStatus";
import { useAuth } from "@/context/AuthContext";
import { useMenuVisibility } from "@/context/MenuVisibilityContext";
import type { FeatureKey } from "@/lib/features";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  masterOnly?: boolean;
  feature?: FeatureKey;
  // Exact-match the active state instead of a startsWith prefix — needed
  // when another nav item's href is a deeper path under this one (e.g.
  // "/points" vs "/points/petshop") so only one lights up at a time.
  exact?: boolean;
  external?: boolean;
}

const ICON_DASHBOARD = (
  <>
    <rect x="3" y="3" width="7.5" height="9" rx="2.2" />
    <rect x="13.5" y="3" width="7.5" height="5.5" rx="2.2" />
    <rect x="13.5" y="11.5" width="7.5" height="9.5" rx="2.2" />
    <rect x="3" y="15" width="7.5" height="6" rx="2.2" />
  </>
);

const ICON_TARGET = (
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4.8" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
  </>
);

const ICON_STAR = (
  <path d="M12 2.4l2.78 5.88 6.47.82-4.74 4.5 1.18 6.4L12 16.9l-5.69 3.1 1.18-6.4-4.74-4.5 6.47-.82L12 2.4z" />
);

const ICON_TROPHY = (
  <>
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
    <path d="M5 21h14" />
    <path d="M10 14.7V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.1 7 21" />
    <path d="M14 14.7V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.1 17 21" />
    <path d="M18 3H6v6a6 6 0 0 0 12 0V3Z" />
  </>
);

export function Sidebar({ status }: { status: SystemStatus | null }) {
  const location = useLocation();
  const pathname = location.pathname;
  const { role, username, canAccess } = useAuth();
  const { isHidden } = useMenuVisibility();

  function renderNavGroup(label: string, items: NavItem[]) {
    const visible = items.filter((item) => {
      if (item.masterOnly && role !== "master") return false;
      if (item.feature && !canAccess(item.feature)) return false;
      if (isHidden(item.href)) return false;
      return true;
    });
    if (visible.length === 0) return null;
    return (
      <div className="space-y-1">
        <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted/85">
          {label}
        </div>
        {visible.map((link) => {
          const active =
            link.href === "/dashboard"
              ? pathname === "/dashboard" || pathname === "/"
              : link.exact
              ? pathname === link.href
              : pathname?.startsWith(link.href);

          const className = `flex items-center gap-2.5 rounded-full px-3.5 py-2 text-xs font-medium transition-all ${
            active && !link.external
              ? "bg-accent/14 text-accent border border-accent/28 font-semibold shadow-2xs"
              : "border border-transparent text-muted hover:bg-surface-hover hover:text-foreground"
          }`;

          const content = (
            <>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={active && !link.external ? "2.1" : "1.85"}
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`shrink-0 transition-colors ${
                  active && !link.external ? "text-accent" : "text-muted"
                }`}
              >
                {link.icon}
              </svg>
              <span className="truncate tracking-[-0.01em]">{link.label}</span>
              {link.external && (
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="ml-auto text-muted/60 shrink-0"
                >
                  <path d="M7 17L17 7M7 7h10v10" />
                </svg>
              )}
              {link.masterOnly && (
                <span className="ml-auto text-[9px] font-bold tracking-wide text-amber-600 dark:text-amber-400 bg-amber-500/12 border border-amber-500/25 rounded-full px-1.5 py-0.5">
                  M
                </span>
              )}
              {!link.masterOnly && !link.external && active && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-accent shadow-2xs" />
              )}
            </>
          );

          if (link.external) {
            return (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className={className}
              >
                {content}
              </a>
            );
          }

          return (
            <Link key={link.href} to={link.href} className={className}>
              {content}
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <aside className="hidden md:flex md:w-64 md:flex-col md:shrink-0 sticky top-3.5 h-[calc(100vh-1.75rem)] z-40 rounded-[28px] liquid-glass-chrome select-none overflow-hidden">
      {/* Brand Header */}
      <div className="pt-4 pb-3 px-4 flex items-center justify-between border-b border-border/60">
        <Link to="/dashboard" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-[12px] app-icon-glass text-white grid place-items-center text-xs font-bold tracking-tight transition-transform group-hover:scale-105">
            BE
          </div>
          <div className="flex flex-col">
            <span className="font-semibold tracking-[-0.02em] text-sm text-foreground leading-none">
              Analisa<span className="text-accent">BEe</span>
            </span>
            <span className="text-[11px] text-muted mt-0.5 font-medium">
              Retail Intelligence
            </span>
          </div>
        </Link>
      </div>

      {/* Live Operational Status Widget */}
      <div className="px-3.5 pt-3 pb-2">
        <div className="rounded-[18px] border border-border/70 bg-surface-subtle/70 p-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-xs font-semibold tracking-[-0.01em] text-foreground">
                {status ? `${status.outletCount} Outlet` : "Memuat..."}
              </span>
            </div>
            <span className="text-[11px] tabular-nums text-muted font-medium">
              {status ? `${formatNumber(status.saleRowCount)} baris` : ""}
            </span>
          </div>
          <div className="mt-1 text-[10px] text-muted truncate">
            {status?.lastImportFilename ? (
              <span title={status.lastImportFilename}>
                File: <span className="font-medium text-foreground">{status.lastImportFilename}</span>
              </span>
            ) : (
              "Live Retail System"
            )}
          </div>
        </div>
      </div>

      {/* Navigation Links with Group Headers */}
      <nav className="flex-1 px-3 py-2.5 space-y-4 overflow-y-auto">
        {/* Group: Bandung */}
        {renderNavGroup("Cabang Bandung", [
          { href: "/dashboard", label: "Dashboard", feature: "dashboard", icon: ICON_DASHBOARD },
          { href: "/target", label: "Target Harian", feature: "target_bandung", icon: ICON_TARGET },
          { href: "/points", label: "Poin Aksesoris", feature: "points", exact: true, icon: ICON_STAR },
          { href: "/points/tg", label: "Poin TG", feature: "points_tg", exact: true, icon: ICON_STAR },
          { href: "/points/petshop", label: "Poin Petshop", feature: "points_petshop", icon: ICON_STAR },
          { href: "/points/sp", label: "Poin SP/Voucher", feature: "points_sp", icon: ICON_STAR },
          { href: "/points/atensi", label: "Poin Atensi", feature: "points_atensi", icon: ICON_STAR },
          { href: "/papan-poin", label: "Papan Poin (TV)", external: true, icon: ICON_TROPHY },
        ])}
        {/* Group: Cimahi */}
        {renderNavGroup("Cabang Cimahi", [
          { href: "/cimahi/dashboard", label: "Dashboard", feature: "dashboard_cimahi", icon: ICON_DASHBOARD },
          { href: "/cimahi/target", label: "Target Harian", feature: "target_cimahi", icon: ICON_TARGET },
          { href: "/cimahi/points", label: "Poin Aksesoris", feature: "points_cimahi", exact: true, icon: ICON_STAR },
          { href: "/cimahi/points/tg", label: "Poin TG", feature: "points_cimahi_tg", exact: true, icon: ICON_STAR },
          { href: "/cimahi/points/petshop", label: "Poin Petshop", feature: "points_cimahi_petshop", icon: ICON_STAR },
          { href: "/cimahi/points/sp", label: "Poin SP/Voucher", feature: "points_cimahi_sp", icon: ICON_STAR },
          { href: "/cimahi/points/atensi", label: "Poin Atensi", feature: "points_cimahi_atensi", icon: ICON_STAR },
          { href: "/papan-poin/cimahi", label: "Papan Poin (TV)", external: true, icon: ICON_TROPHY },
        ])}
        {/* Group: Dimensi Analisis */}
        {renderNavGroup("Dimensi Analisis", [
          { href: "/items", label: "Item & SKU", feature: "items", exact: true, icon: <path d="M4 7h16M4 12h16M4 17h10" /> },
          {
            href: "/items/categories",
            label: "Kategori Item",
            feature: "item_categories",
            icon: (
              <>
                <rect x="3" y="3" width="7" height="7" rx="1.8" />
                <rect x="14" y="3" width="7" height="7" rx="1.8" />
                <rect x="3" y="14" width="7" height="7" rx="1.8" />
                <path d="M14 17.5h7M17.5 14v7" />
              </>
            ),
          },
          {
            href: "/outlets",
            label: "Performa Outlet",
            feature: "outlets",
            icon: <path d="M3 9.5 12 3l9 6.5M5 9v10a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V9M9.5 20.5v-6h5v6" />,
          },
          {
            href: "/employees",
            label: "Pegawai & Staff",
            feature: "employees",
            icon: (
              <>
                <circle cx="12" cy="8" r="3.4" />
                <path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" />
              </>
            ),
          },
          {
            href: "/transactions",
            label: "Daftar Transaksi",
            feature: "transactions",
            icon: (
              <>
                <rect x="4" y="4" width="16" height="16" rx="2.5" />
                <path d="M4 10h16M9 10v10" />
              </>
            ),
          },
          {
            href: "/purchases",
            label: "Pembelian & Suplier",
            feature: "purchases",
            icon: (
              <>
                <path d="M6 2.5 3.5 6.5V19a2.5 2.5 0 0 0 2.5 2.5h12a2.5 2.5 0 0 0 2.5-2.5V6.5L18 2.5Z" />
                <path d="M3.5 6.5h17" />
                <path d="M16 10.5a4 4 0 0 1-8 0" />
              </>
            ),
          },
        ])}
        {/* Group: Manajemen */}
        {renderNavGroup("Manajemen Data & Sistem", [
          { href: "/import", label: "Import & Batch", feature: "import", icon: <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" /> },
          {
            href: "/analisa-data",
            label: "Analisa Data",
            feature: "data_explorer",
            icon: (
              <>
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </>
            ),
          },
          {
            href: "/log",
            label: "Log Aktivitas",
            feature: "activity_log",
            icon: (
              <>
                <rect x="3" y="4" width="18" height="17" rx="2.5" />
                <path d="M7 8.5h10M7 12.5h10M7 16.5h6" />
              </>
            ),
          },
          {
            href: "/settings",
            label: "Pengaturan",
            masterOnly: true,
            icon: (
              <>
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </>
            ),
          },
        ])}
      </nav>

      {/* Footer / System Meta */}
      <div className="px-3.5 py-3 border-t border-border/60 text-[11px] text-muted space-y-1.5">
        <div className="px-1.5 flex items-center justify-between gap-2">
          <span className="font-medium text-foreground/85 truncate">
            {username ? `@${username}` : "AnalisaBEe"}
          </span>
          {role && (
            <span
              className={`shrink-0 text-[9px] font-bold tracking-wider px-2 py-0.5 rounded-full border ${
                role === "master"
                  ? "text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/30"
                  : "text-sky-600 dark:text-sky-400 bg-sky-500/12 border-sky-500/30"
              }`}
            >
              {role.toUpperCase()}
            </span>
          )}
        </div>
        <Link
          to="/akun"
          className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium transition-all ${
            pathname?.startsWith("/akun")
              ? "bg-accent/14 text-accent border border-accent/28 font-semibold"
              : "border border-transparent text-muted hover:bg-surface-hover hover:text-foreground"
          }`}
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
            className={pathname?.startsWith("/akun") ? "text-accent" : "text-muted"}
          >
            <circle cx="7.5" cy="15.5" r="4.5" />
            <path d="m21 2-9.6 9.6" />
            <path d="m15.5 7.5 3 3L22 7l-3-3" />
          </svg>
          <span>Ubah Kata Sandi</span>
        </Link>
      </div>
    </aside>
  );
}
