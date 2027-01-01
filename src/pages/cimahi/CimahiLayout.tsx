import { Link, useLocation, Outlet } from "react-router-dom";

const TABS = [
  { href: "/cimahi/target", label: "Laporan Harian", exact: true },
  { href: "/cimahi/target/analitik", label: "Analitik Eksekutif" },
  { href: "/cimahi/target/jam-operasional", label: "Jam Operasional" },
];

export function CimahiLayout() {
  const location = useLocation();
  const pathname = location.pathname;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-foreground">Target Penjualan Harian — Cimahi</h1>
          <p className="text-xs text-muted mt-0.5">
            Pencapaian target Server, Tartun, Petshop, Aksesoris &amp; SP/Voucher per outlet cabang Cimahi.
          </p>
        </div>
        <nav className="inline-flex items-center gap-1 p-1 rounded-full liquid-glass-pill shrink-0 self-start md:self-auto">
          {TABS.map((tab) => {
            const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                to={tab.href}
                className={`px-3.5 py-1.5 text-xs rounded-full transition-all ${
                  active
                    ? "bg-accent/15 text-accent font-semibold shadow-2xs"
                    : "text-muted hover:text-foreground font-medium"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </div>
      <Outlet />
    </div>
  );
}
