import React, { useState } from "react";
import { Link, useNavigate, useSearchParams, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ThemeToggle } from "../components/ThemeToggle";

export function LoginPage() {
  const { authenticated, checkAuth } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawFrom = searchParams.get("from") ?? "";
  const from = /^\/(?!\/)/.test(rawFrom) ? rawFrom : "/dashboard";

  if (authenticated === true) {
    return <Navigate to={from} replace />;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const MAX_RETRIES = 3;
    let lastError: unknown;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: username.trim(), password }),
        });
        const data = await res.json();
        if (!res.ok) {
          // Wrong password or other server error — don't retry
          setError(data.error || "Gagal masuk.");
          setLoading(false);
          return;
        }
        await checkAuth();
        navigate(from, { replace: true });
        return;
      } catch (err) {
        // Network error (server still starting) — retry after short delay
        lastError = err;
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, 1000));
        }
      }
    }

    setError("Terjadi kesalahan jaringan. Pastikan server berjalan.");
    setLoading(false);
    void lastError;
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center p-4 overflow-hidden select-none">
      {/* Top action: Theme switch */}
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative w-full max-w-sm">
        {/* Brand Card */}
        <div className="rounded-[28px] liquid-glass-chrome p-7 space-y-6">
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="w-12 h-12 rounded-[15px] app-icon-glass text-white grid place-items-center text-lg font-bold tracking-tight mb-1">
              BE
            </div>
            <h1 className="text-xl font-semibold tracking-[-0.025em] text-foreground">
              Analisa<span className="text-accent">BEe</span>
            </h1>
            <p className="text-xs text-muted leading-relaxed">
              Platform intelijen dan analisis penjualan ritel multi-outlet. Masuk dengan akun Anda untuk melanjutkan.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-xs font-semibold text-foreground mb-1.5">
                Username
              </label>
              <input
                id="username"
                name="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="master"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full rounded-xl border border-border/80 bg-surface-subtle px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="password" className="block text-xs font-semibold text-foreground">
                  Kata Sandi
                </label>
                <Link
                  to="/lupa-password"
                  className="text-[11px] font-medium text-accent hover:underline"
                >
                  Lupa kata sandi?
                </Link>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password..."
                required
                autoComplete="current-password"
                className="w-full rounded-xl border border-border/80 bg-surface-subtle px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/25 focus:border-accent transition-all"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full btn-liquid-primary px-4 py-2.5 text-sm font-semibold active:scale-[0.99] transition-all disabled:opacity-60"
            >
              {loading ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Memeriksa...</span>
                </>
              ) : (
                <span>Masuk ke Dashboard</span>
              )}
            </button>
          </form>

          {/* Karyawan tanpa akun login bisa langsung cek papan poin di sini —
              halaman publik ini tidak butuh Username/Kata Sandi di atas. */}
          <div className="space-y-2 pt-2 border-t border-border/50">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted text-center">
              🏆 Papan Poin Karyawan
            </p>
            <div className="space-y-1.5">
              <div className="text-[10px] font-medium text-muted">Cabang Bandung:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { href: "/papan-poin", label: "Aksesoris" },
                  { href: "/papan-poin/petshop", label: "Petshop" },
                  { href: "/papan-poin/sp", label: "SP/Voucher" },
                ].map((board) => (
                  <a
                    key={board.href}
                    href={board.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 rounded-full liquid-glass-pill px-2 py-1.5 text-[11px] font-semibold text-foreground hover:border-accent/40 transition-all"
                  >
                    {board.label}
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0">
                      <path d="M7 17L17 7M7 7h10v10" />
                    </svg>
                  </a>
                ))}
              </div>
              <div className="text-[10px] font-medium text-muted pt-1">Cabang Cimahi:</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { href: "/papan-poin/cimahi", label: "Aksesoris" },
                  { href: "/papan-poin/cimahi/petshop", label: "Petshop" },
                  { href: "/papan-poin/cimahi/sp", label: "SP/Voucher" },
                ].map((board) => (
                  <a
                    key={board.href}
                    href={board.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1 rounded-full liquid-glass-pill px-2 py-1.5 text-[11px] font-semibold text-foreground hover:border-accent/40 transition-all"
                  >
                    {board.label}
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0">
                      <path d="M7 17L17 7M7 7h10v10" />
                    </svg>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer info */}
        <p className="text-center text-[11px] text-muted/70 mt-5 font-mono">
          AnalisaBEe · React SPA & Prisma
        </p>
      </div>
    </div>
  );
}
