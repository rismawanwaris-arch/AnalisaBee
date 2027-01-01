import { Link, useLocation, Outlet } from "react-router-dom";

interface PointsLayoutProps {
  branch?: "BANDUNG" | "CIMAHI";
}

export function PointsLayout({ branch = "BANDUNG" }: PointsLayoutProps = {}) {
  const location = useLocation();
  const pathname = location.pathname;
  const isTg =
    (branch === "BANDUNG" && pathname.startsWith("/points/tg")) ||
    (branch === "CIMAHI" && pathname.startsWith("/cimahi/points/tg"));
  const isPetshop =
    (branch === "BANDUNG" && pathname.startsWith("/points/petshop")) ||
    (branch === "CIMAHI" && pathname.startsWith("/cimahi/points/petshop"));
  const isSp =
    (branch === "BANDUNG" && pathname.startsWith("/points/sp")) ||
    (branch === "CIMAHI" && pathname.startsWith("/cimahi/points/sp"));
  const isAtensi =
    (branch === "BANDUNG" && pathname.startsWith("/points/atensi")) ||
    (branch === "CIMAHI" && pathname.startsWith("/cimahi/points/atensi"));
  const isGabungan =
    (branch === "BANDUNG" && pathname.startsWith("/points/gabungan")) ||
    (branch === "CIMAHI" && pathname.startsWith("/cimahi/points/gabungan"));

  const TABS =
    branch === "BANDUNG"
      ? [
          { href: "/points", label: "Aksesoris", exact: true },
          { href: "/points/tg", label: "Tempered Glass (TG)", exact: true },
          { href: "/points/petshop", label: "Petshop", exact: true },
          { href: "/points/sp", label: "SP/Voucher (di aktivasi)", exact: true },
          { href: "/points/atensi", label: "Poin Atensi", exact: true },
          { href: "/points/gabungan", label: "Gabungan Poin", exact: true },
        ]
      : [
          { href: "/cimahi/points", label: "Aksesoris", exact: true },
          { href: "/cimahi/points/tg", label: "Tempered Glass (TG)", exact: true },
          { href: "/cimahi/points/petshop", label: "Petshop", exact: true },
          { href: "/cimahi/points/sp", label: "SP/Voucher (di aktivasi)", exact: true },
          { href: "/cimahi/points/atensi", label: "Poin Atensi", exact: true },
          { href: "/cimahi/points/gabungan", label: "Gabungan Poin", exact: true },
        ];

  const titleSuffix =
    branch === "CIMAHI"
      ? isTg
        ? " — Tempered Glass (Cimahi)"
        : isPetshop
        ? " — Petshop (Cimahi)"
        : isSp
        ? " — SP/Voucher (di aktivasi) (Cimahi)"
        : isAtensi
        ? " — Poin Atensi (Cimahi)"
        : isGabungan
        ? " — Gabungan Poin Custom (Cimahi)"
        : " — Aksesoris (Cimahi)"
      : isTg
      ? " — Tempered Glass (Bandung)"
      : isPetshop
      ? " — Petshop (Bandung)"
      : isSp
      ? " — SP/Voucher (di aktivasi) (Bandung)"
      : isAtensi
      ? " — Poin Atensi (Bandung)"
      : isGabungan
      ? " — Gabungan Poin Custom (Bandung)"
      : " — Aksesoris (Bandung)";

  const publicBoardHref =
    branch === "CIMAHI"
      ? isTg
        ? "/papan-poin/cimahi/tg"
        : isPetshop
        ? "/papan-poin/cimahi/petshop"
        : isSp
        ? "/papan-poin/cimahi/sp"
        : isAtensi
        ? "/papan-poin/cimahi/atensi"
        : "/papan-poin/cimahi"
      : isTg
      ? "/papan-poin/tg"
      : isPetshop
      ? "/papan-poin/petshop"
      : isSp
      ? "/papan-poin/sp"
      : isAtensi
      ? "/papan-poin/atensi"
      : "/papan-poin";

  return (
    <div className="space-y-5">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-lg font-semibold tracking-[-0.02em] text-foreground">
            Poin &amp; Insentif Penjualan{titleSuffix}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Akumulasi poin produk terjual per pegawai untuk penilaian performa dan insentif.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <nav className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[22px] sm:rounded-full liquid-glass-pill">
            {TABS.map((tab) => {
              const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
              return (
                <Link
                  key={tab.href}
                  to={tab.href}
                  className={`px-3 py-1.5 text-xs rounded-full whitespace-nowrap transition-all ${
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
          {isSp && (
            <Link
              to="/import#sp-points"
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/14 px-3.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20 transition-all"
              title="Import Poin SP dari Excel"
            >
              + Import Poin SP
            </Link>
          )}
          <a
            href={publicBoardHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full liquid-glass-pill px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-hover transition-all"
            title="Buka papan poin publik (tanpa login) di tab baru"
          >
            Papan Poin
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 17L17 7M7 7h10v10" />
            </svg>
          </a>
        </div>
      </div>
      <Outlet />
    </div>
  );
}
