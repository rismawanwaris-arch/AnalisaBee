import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatDate, formatNumber, formatRupiah } from "@/lib/format";
import { PurchaseBatchHistory, type PurchaseBatchHistoryHandle } from "@/components/PurchaseBatchHistory";
import { usePeriod } from "@/context/PeriodContext";
import { computePreviousPeriod } from "@/lib/useMonthPeriod";

interface PurchaseKpiSummary {
  totalSpend: number;
  invoiceCount: number;
  vendorCount: number;
  totalQty: number;
  distinctItemCount: number;
}

interface VendorSummaryRow {
  vendor: string;
  invoiceCount: number;
  totalSpend: number;
  totalQty: number;
  distinctItemCount: number;
  avgPerInvoice: number;
  percentage: number;
}

interface PurchaseInvoiceListItem {
  id: number;
  invoiceNumber: string;
  date: string;
  vendor: string;
  outletName: string;
  currency: string;
  itemCount: number;
  totalQty: number;
  subtotal: number;
  discount: number;
  tax: number;
  otherFee: number;
  total: number;
}

interface PurchaseInvoiceDetailItem {
  id: number;
  itemSeq: number | null;
  itemCode: string;
  itemName: string;
  qty: number;
  unit: string;
  price: number;
  discount: number;
  tax: number;
  subtotal: number;
}

interface PurchaseInvoiceDetail {
  id: number;
  invoiceNumber: string;
  date: string;
  refInvoice: string | null;
  outletName: string;
  vendor: string;
  currency: string;
  subtotal: number;
  tax: number;
  discount: number;
  otherFee: number;
  total: number;
  items: PurchaseInvoiceDetailItem[];
}

interface TopPurchasedItemRow {
  itemCode: string;
  itemName: string;
  vendor: string;
  totalQty: number;
  totalSpend: number;
  avgPrice: number;
}

interface PurchaseImportPreviewData {
  filename: string;
  totalInvoices: number;
  totalItems: number;
  newCount: number;
  duplicateCount: number;
  errorCount: number;
  periodStart: string | null;
  periodEnd: string | null;
  totalSpend: number;
  errors: { row: number; message: string }[];
  duplicates: {
    invoiceNumber: string;
    date: string;
    vendor: string;
    outletName: string;
    total: number;
    itemsCount: number;
    existingDate: string;
    existingVendor: string;
    existingOutlet: string;
    existingTotal: number;
    existingBatch: {
      id: number;
      filename: string;
      uploadedAt: string;
    } | null;
  }[];
  newSample: {
    invoiceNumber: string;
    date: string;
    vendor: string;
    outletName: string;
    total: number;
    itemsCount: number;
  }[];
}

export function PurchasesPage() {
  const [activeTab, setActiveTab] = useState<"vendors" | "invoices" | "items">("vendors");
  const { currentPeriod, periodStartDay, loaded: periodLoaded } = usePeriod();

  // Date Filters — defaults to current month / running month period
  const [datePreset, setDatePreset] = useState<"this_month" | "last_month" | "all" | "custom">("this_month");
  const [fromDate, setFromDate] = useState(() => currentPeriod.from);
  const [toDate, setToDate] = useState(() => currentPeriod.to);

  const periodInitialised = useRef(false);
  useEffect(() => {
    if (periodLoaded && !periodInitialised.current) {
      periodInitialised.current = true;
      if (datePreset === "this_month") {
        setFromDate(currentPeriod.from);
        setToDate(currentPeriod.to);
      }
    }
  }, [periodLoaded, currentPeriod.from, currentPeriod.to, datePreset]);

  // Select Filters
  const [selectedVendor, setSelectedVendor] = useState("");
  const [selectedOutlet, setSelectedOutlet] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Options
  const [vendorOptions, setVendorOptions] = useState<string[]>([]);
  const [outletOptions, setOutletOptions] = useState<string[]>([]);

  // Data states
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<PurchaseKpiSummary | null>(null);
  const [vendorRows, setVendorRows] = useState<VendorSummaryRow[]>([]);
  const [invoices, setInvoices] = useState<PurchaseInvoiceListItem[]>([]);
  const [topItems, setTopItems] = useState<TopPurchasedItemRow[]>([]);

  // Invoice Detail Modal
  const [activeInvoiceDetail, setActiveInvoiceDetail] = useState<PurchaseInvoiceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Import Modal & Duplicate Detection
  const [showImportModal, setShowImportModal] = useState(false);
  const [importTab, setImportTab] = useState<"file" | "paste">("file");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importText, setImportText] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<PurchaseImportPreviewData | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "overwrite">("skip");
  const [showDuplicateList, setShowDuplicateList] = useState(false);
  const [showNewList, setShowNewList] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const historyRef = useRef<PurchaseBatchHistoryHandle>(null);

  // Quick Date Presets
  function applyDatePreset(preset: "this_month" | "last_month" | "all" | "custom") {
    setDatePreset(preset);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
    } else if (preset === "this_month") {
      setFromDate(currentPeriod.from);
      setToDate(currentPeriod.to);
    } else if (preset === "last_month") {
      const prev = computePreviousPeriod(periodStartDay);
      setFromDate(prev.from);
      setToDate(prev.to);
    }
  }

  // Build query string
  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (selectedVendor) params.set("vendor", selectedVendor);
    if (selectedOutlet) params.set("outlet", selectedOutlet);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    return params.toString();
  }, [fromDate, toDate, selectedVendor, selectedOutlet, searchQuery]);

  // Load filter options
  const loadOptions = useCallback(async () => {
    try {
      const res = await fetch("/api/purchases/options");
      if (res.ok) {
        const data = await res.json();
        setVendorOptions(data.vendors || []);
        setOutletOptions(data.outlets || []);
      }
    } catch {
      // ignore
    }
  }, []);

  // Load dashboard data
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, venRes, invRes, itemRes] = await Promise.all([
        fetch(`/api/purchases/summary?${queryString}`),
        fetch(`/api/purchases/vendors?${queryString}`),
        fetch(`/api/purchases/invoices?${queryString}&pageSize=100`),
        fetch(`/api/purchases/top-items?${queryString}&limit=30`),
      ]);

      if (sumRes.ok) setSummary(await sumRes.json());
      if (venRes.ok) setVendorRows(await venRes.json());
      if (invRes.ok) {
        const data = await invRes.json();
        setInvoices(data.rows || []);
      }
      if (itemRes.ok) setTopItems(await itemRes.json());
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [queryString]);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!activeInvoiceDetail && !detailLoading && !showImportModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showImportModal && !importBusy) {
        setShowImportModal(false);
        setPreviewData(null);
        setImportError(null);
      } else if (activeInvoiceDetail) {
        setActiveInvoiceDetail(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeInvoiceDetail, detailLoading, showImportModal, importBusy]);

  // Open invoice detail modal
  async function openInvoiceDetail(idOrNumber: number | string) {
    setDetailLoading(true);
    setActiveInvoiceDetail(null);
    try {
      const res = await fetch(`/api/purchases/invoices/${encodeURIComponent(idOrNumber)}`);
      if (res.ok) {
        setActiveInvoiceDetail(await res.json());
      } else {
        alert("Gagal memuat detail nota pembelian.");
      }
    } catch {
      alert("Terjadi kesalahan jaringan.");
    } finally {
      setDetailLoading(false);
    }
  }

  function resetImportModal() {
    setShowImportModal(false);
    setPreviewData(null);
    setImportError(null);
    setShowDuplicateList(false);
    setShowNewList(false);
    setDuplicateMode("skip");
  }

  function handleBackToInput() {
    setPreviewData(null);
    setImportError(null);
    setShowDuplicateList(false);
    setShowNewList(false);
  }

  // Handle Check Duplicates / Preview
  async function handleCheckDuplicates(e: React.FormEvent) {
    e.preventDefault();
    setPreviewLoading(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      let res: Response;
      if (importTab === "file") {
        if (!importFile) {
          setImportError("Pilih file Excel/CSV terlebih dahulu.");
          setPreviewLoading(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", importFile);
        res = await fetch("/api/purchases/preview", { method: "POST", body: fd });
      } else {
        if (!importText.trim()) {
          setImportError("Salin dan tempel data CSV/teks terlebih dahulu.");
          setPreviewLoading(false);
          return;
        }
        res = await fetch("/api/purchases/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: importText }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || "Gagal memeriksa data file pembelian.");
      } else {
        setPreviewData(data);
        setDuplicateMode("skip");
      }
    } catch {
      setImportError("Terjadi kesalahan jaringan saat memeriksa file.");
    } finally {
      setPreviewLoading(false);
    }
  }

  // Handle Import Submit
  async function handleImportSubmit() {
    if (!previewData) return;
    setImportBusy(true);
    setImportError(null);
    setImportSuccess(null);

    try {
      let res: Response;
      if (importTab === "file") {
        if (!importFile) {
          setImportError("File tidak ditemukan. Silakan pilih kembali file Anda.");
          setImportBusy(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", importFile);
        fd.append("duplicateMode", duplicateMode);
        res = await fetch("/api/purchases/import", { method: "POST", body: fd });
      } else {
        if (!importText.trim()) {
          setImportError("Salin dan tempel data CSV/teks terlebih dahulu.");
          setImportBusy(false);
          return;
        }
        res = await fetch("/api/purchases/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: importText, duplicateMode }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || "Gagal memproses import data.");
      } else {
        const periode =
          data.periodStart && data.periodEnd
            ? data.periodStart === data.periodEnd
              ? ` Periode: ${formatDate(data.periodStart)}.`
              : ` Periode: ${formatDate(data.periodStart)} – ${formatDate(data.periodEnd)}.`
            : "";
        const skippedTxt = data.skippedInvoices > 0 ? `, ${data.skippedInvoices} faktur duplikat dilewati` : "";
        const updatedTxt = data.updatedInvoices > 0 ? `, ${data.updatedInvoices} diperbarui` : "";

        setImportSuccess(
          `✓ Berhasil mengimpor ${data.insertedInvoices} faktur baru${skippedTxt}${updatedTxt} (${data.totalItems} baris barang). Total belanja: ${formatRupiah(data.totalSpend)}.${periode}`
        );
        setShowImportModal(false);
        setPreviewData(null);
        setImportFile(null);
        setImportText("");
        await loadOptions();
        await loadData();
        await historyRef.current?.reload();
      }
    } catch {
      setImportError("Terjadi kesalahan jaringan saat mengunggah data.");
    } finally {
      setImportBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/60">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-accent shrink-0" />
            <h1 className="text-xl font-semibold tracking-[-0.025em] text-foreground">Pembelian &amp; Suplier</h1>
          </div>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            Analisis rekapitulasi belanja masuk per vendor / suplier serta pemeriksaan nota faktur pembelian barang.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full btn-liquid-primary px-4 py-1.5 text-xs font-semibold transition-all"
          >
            📥 Import Nota Pembelian
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {importSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center justify-between gap-3 text-xs text-emerald-700 dark:text-emerald-400 font-medium animate-in fade-in">
          <div className="flex items-center gap-2">
            <span>✅</span>
            <span>{importSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportSuccess(null)}
            className="text-muted hover:text-foreground text-xs"
          >
            ✕
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="rounded-[22px] glass-surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Quick Presets */}
          <div className="inline-flex rounded-full liquid-glass-pill p-1">
            {(
              [
                ["this_month", periodStartDay > 1 ? "Periode Berjalan" : "Bulan Ini"],
                ["last_month", periodStartDay > 1 ? "Periode Lalu" : "Bulan Lalu"],
                ["all", "Semua Data"],
              ] as const
            ).map(([p, label]) => (
              <button
                key={p}
                type="button"
                onClick={() => applyDatePreset(p)}
                className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-all ${
                  datePreset === p ? "bg-accent/15 text-accent shadow-2xs" : "text-muted hover:text-foreground font-medium"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Reset Filters */}
          {(datePreset !== "this_month" || fromDate !== currentPeriod.from || toDate !== currentPeriod.to || selectedVendor || selectedOutlet || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                applyDatePreset("this_month");
                setSelectedVendor("");
                setSelectedOutlet("");
                setSearchQuery("");
              }}
              className="text-xs text-rose-500 hover:text-rose-600 font-semibold transition-colors"
            >
              ✕ Reset Filter
            </button>
          )}
        </div>

        {/* Detailed Filter Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 pt-1">
          <div>
            <label htmlFor="purchases-from-date" className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
              Dari Tanggal
            </label>
            <input
              id="purchases-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setDatePreset("custom");
                setFromDate(e.target.value);
              }}
              className="w-full rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="purchases-to-date" className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
              Sampai Tanggal
            </label>
            <input
              id="purchases-to-date"
              type="date"
              value={toDate}
              onChange={(e) => {
                setDatePreset("custom");
                setToDate(e.target.value);
              }}
              className="w-full rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="purchases-vendor" className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
              Pilih Suplier / Vendor
            </label>
            <select
              id="purchases-vendor"
              value={selectedVendor}
              onChange={(e) => setSelectedVendor(e.target.value)}
              className="w-full rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            >
              <option value="">Semua Suplier ({vendorOptions.length})</option>
              {vendorOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="purchases-outlet" className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
              Cabang / Gudang Penerima
            </label>
            <select
              id="purchases-outlet"
              value={selectedOutlet}
              onChange={(e) => setSelectedOutlet(e.target.value)}
              className="w-full rounded-lg border border-border/80 bg-surface-subtle px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            >
              <option value="">Semua Lokasi ({outletOptions.length})</option>
              {outletOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="purchases-search" className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-1">
              Pencarian Cepat
            </label>
            <input
              id="purchases-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="No Faktur / Nama Item..."
              className="w-full rounded-lg border border-border/80 bg-surface-subtle px-3 py-1.5 text-xs text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
            />
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="rounded-[22px] glass-surface-card p-4">
          <p className="text-xs font-medium text-muted">Total Belanja Masuk</p>
          <p className="text-xl font-semibold tabular-nums tracking-[-0.03em] text-emerald-600 dark:text-emerald-400 mt-1.5">
            {formatRupiah(summary?.totalSpend ?? 0)}
          </p>
          <p className="text-xs text-muted mt-1">Nilai kotor seluruh faktur pembelian</p>
        </div>
        <div className="rounded-[22px] glass-surface-card p-4">
          <p className="text-xs font-medium text-muted">Total Nota / Faktur</p>
          <p className="text-xl font-semibold tabular-nums tracking-[-0.03em] text-foreground mt-1.5">
            {formatNumber(summary?.invoiceCount ?? 0)} <span className="text-xs font-normal text-muted">nota</span>
          </p>
          <p className="text-xs text-muted mt-1">Transaksi nota pembelian masuk</p>
        </div>
        <div className="rounded-[22px] glass-surface-card p-4">
          <p className="text-xs font-medium text-muted">Suplier Aktif</p>
          <p className="text-xl font-semibold tabular-nums tracking-[-0.03em] text-accent mt-1.5">
            {formatNumber(summary?.vendorCount ?? 0)} <span className="text-xs font-normal text-muted">suplier</span>
          </p>
          <p className="text-xs text-muted mt-1">Vendor yang menyuplai barang</p>
        </div>
        <div className="rounded-[22px] glass-surface-card p-4">
          <p className="text-xs font-medium text-muted">Total Kuantitas Masuk</p>
          <p className="text-xl font-semibold tabular-nums tracking-[-0.03em] text-foreground mt-1.5">
            {formatNumber(summary?.totalQty ?? 0)} <span className="text-xs font-normal text-muted">pcs</span>
          </p>
          <p className="text-xs text-muted mt-1">{formatNumber(summary?.distinctItemCount ?? 0)} varian barang</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-full liquid-glass-pill p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("vendors")}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all ${
            activeTab === "vendors"
              ? "bg-accent/15 text-accent shadow-2xs"
              : "text-muted hover:text-foreground font-medium"
          }`}
        >
          🏢 Rekap per Suplier ({vendorRows.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("invoices")}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all ${
            activeTab === "invoices"
              ? "bg-accent/15 text-accent shadow-2xs"
              : "text-muted hover:text-foreground font-medium"
          }`}
        >
          🧾 Daftar Nota / Faktur ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("items")}
          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all ${
            activeTab === "items"
              ? "bg-accent/15 text-accent shadow-2xs"
              : "text-muted hover:text-foreground font-medium"
          }`}
        >
          📦 Item Terbanyak Dibeli ({topItems.length})
        </button>
      </div>

      {/* TAB 1: PER VENDOR / SUPLIER */}
      {activeTab === "vendors" && (
        <div className="rounded-[22px] glass-surface-table overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-subtle/80 text-muted text-left border-b border-border/80">
                <tr>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase w-12 text-center">No</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Nama Suplier / Vendor</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Jumlah Faktur</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Varian Item</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Qty (Pcs)</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Pembelian</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Rata-rata / Nota</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-center w-36">Porsi Belanja</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-center w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono">
                {loading && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted font-sans">
                      Memuat data suplier...
                    </td>
                  </tr>
                )}
                {!loading && vendorRows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted font-sans">
                      Belum ada data pembelian untuk filter yang dipilih. Silakan klik &quot;Import Nota Pembelian&quot; di atas untuk memasukkan data.
                    </td>
                  </tr>
                )}
                {!loading &&
                  vendorRows.map((v, idx) => (
                    <tr key={v.vendor} className="hover:bg-surface-hover/70 transition-colors">
                      <td className="px-4 py-2.5 text-center text-muted font-sans">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-sans font-semibold text-foreground">
                        {v.vendor}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium text-foreground">
                        {formatNumber(v.invoiceCount)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted">
                        {formatNumber(v.distinctItemCount)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground">
                        {formatNumber(v.totalQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(v.totalSpend)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted font-sans">
                        {formatRupiah(v.avgPerInvoice)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-sans">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.min(100, v.percentage)}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono text-muted w-10 text-right">
                            {v.percentage.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-center font-sans">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedVendor(v.vendor);
                            setActiveTab("invoices");
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline"
                        >
                          Lihat Nota →
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DAFTAR NOTA / FAKTUR */}
      {activeTab === "invoices" && (
        <div className="rounded-[22px] glass-surface-table overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-subtle/80 text-muted text-left border-b border-border/80">
                <tr>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase w-12 text-center">No</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">No Faktur</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Tanggal</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Suplier / Vendor</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Cabang / Gudang</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Qty</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Item</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Nilai Nota</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-center w-28">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono">
                {loading && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted font-sans">
                      Memuat daftar nota pembelian...
                    </td>
                  </tr>
                )}
                {!loading && invoices.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-muted font-sans">
                      Tidak ada faktur pembelian yang sesuai dengan kriteria filter.
                    </td>
                  </tr>
                )}
                {!loading &&
                  invoices.map((inv, idx) => (
                    <tr key={inv.id} className="hover:bg-surface-hover/70 transition-colors">
                      <td className="px-4 py-2.5 text-center text-muted font-sans">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-bold text-foreground">
                        <button
                          type="button"
                          onClick={() => openInvoiceDetail(inv.id)}
                          className="hover:underline text-accent"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="px-4 py-2.5 font-sans text-muted">{inv.date}</td>
                      <td className="px-4 py-2.5 font-sans font-medium text-foreground">{inv.vendor}</td>
                      <td className="px-4 py-2.5 font-sans text-muted">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] bg-surface-subtle border border-border/60">
                          {inv.outletName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground">{formatNumber(inv.totalQty)}</td>
                      <td className="px-4 py-2.5 text-right text-muted">{inv.itemCount} macam</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(inv.total)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-sans">
                        <button
                          type="button"
                          onClick={() => openInvoiceDetail(inv.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-surface-subtle border border-border/80 px-2 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-hover transition-colors shadow-2xs"
                        >
                          👁️ Rincian Nota
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TOP ITEM TERBANYAK DIBELI */}
      {activeTab === "items" && (
        <div className="rounded-[22px] glass-surface-table overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-surface-subtle/80 text-muted text-left border-b border-border/80">
                <tr>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase w-12 text-center">Rank</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Kode Item</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Nama Barang / SKU</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase">Suplier Utama</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Qty Dibeli</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Total Belanja (Rp)</th>
                  <th className="px-4 py-2.5 font-semibold text-[11px] uppercase text-right">Harga Rata-rata Beli</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 font-mono">
                {loading && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted font-sans">
                      Memuat item pembelian...
                    </td>
                  </tr>
                )}
                {!loading && topItems.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted font-sans">
                      Tidak ada data barang pembelian.
                    </td>
                  </tr>
                )}
                {!loading &&
                  topItems.map((it, idx) => (
                    <tr key={`${it.itemCode}-${idx}`} className="hover:bg-surface-hover/70 transition-colors">
                      <td className="px-4 py-2.5 text-center text-muted font-sans font-bold">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-sans text-muted">{it.itemCode}</td>
                      <td className="px-4 py-2.5 font-sans font-semibold text-foreground">{it.itemName}</td>
                      <td className="px-4 py-2.5 font-sans text-muted">{it.vendor}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-foreground">
                        {formatNumber(it.totalQty)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(it.totalSpend)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-muted font-sans">
                        {formatRupiah(it.avgPrice)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RIWAYAT UPLOAD / BATCH IMPORT PEMBELIAN */}
      <PurchaseBatchHistory
        ref={historyRef}
        onChanged={() => {
          loadOptions();
          loadData();
        }}
      />

      {/* MODAL DETAIL NOTA FAKTUR PEMBELIAN */}
      {(activeInvoiceDetail || detailLoading) &&
        createPortal(
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActiveInvoiceDetail(null);
          }}
        >
          <div className="w-full max-w-4xl rounded-[28px] liquid-glass-modal overflow-hidden flex flex-col max-h-[90vh]">
            {detailLoading && (
              <div className="p-16 text-center text-muted text-xs">Memuat nota pembelian...</div>
            )}
            {activeInvoiceDetail && (
              <>
                {/* Header Nota */}
                <div className="p-5 border-b border-border/80 bg-surface-subtle/50 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold font-mono text-accent">
                        📄 Nota Pembelian #{activeInvoiceDetail.invoiceNumber}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-muted">
                      <span>
                        Tanggal: <strong className="text-foreground">{activeInvoiceDetail.date}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Suplier / Vendor: <strong className="text-foreground">{activeInvoiceDetail.vendor}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Penerima: <strong className="text-foreground">{activeInvoiceDetail.outletName}</strong>
                      </span>
                      {activeInvoiceDetail.refInvoice && (
                        <>
                          <span>•</span>
                          <span>
                            Ref: <strong className="text-foreground">{activeInvoiceDetail.refInvoice}</strong>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveInvoiceDetail(null)}
                    className="rounded-lg p-1.5 text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                  >
                    ✕
                  </button>
                </div>

                {/* Table Items */}
                <div className="flex-1 overflow-y-auto p-5">
                  <table className="w-full text-xs">
                    <thead className="bg-surface-subtle text-muted text-left border-b border-border/80 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase w-10 text-center">No</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase w-24">Kode Item</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase">Nama Barang / Produk</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase text-right">Qty</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase text-center w-16">Satuan</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase text-right">Harga Satuan</th>
                        <th className="px-3 py-2 font-semibold text-[11px] uppercase text-right">Subtotal Item</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60 font-mono">
                      {activeInvoiceDetail.items.map((it, idx) => (
                        <tr key={it.id || idx} className="hover:bg-surface-hover/50">
                          <td className="px-3 py-2 text-center text-muted font-sans">{it.itemSeq ?? idx + 1}</td>
                          <td className="px-3 py-2 text-muted font-sans">{it.itemCode}</td>
                          <td className="px-3 py-2 font-sans font-medium text-foreground">{it.itemName}</td>
                          <td className="px-3 py-2 text-right font-bold text-foreground">
                            {formatNumber(it.qty)}
                          </td>
                          <td className="px-3 py-2 text-center font-sans text-muted">{it.unit}</td>
                          <td className="px-3 py-2 text-right text-muted">{formatRupiah(it.price)}</td>
                          <td className="px-3 py-2 text-right font-bold text-foreground">
                            {formatRupiah(it.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Footer Nota */}
                <div className="p-5 border-t border-border/80 bg-surface-subtle/50 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-muted">
                    Total: <strong>{activeInvoiceDetail.items.length}</strong> jenis item
                  </div>
                  <div className="text-right space-y-1">
                    <div className="flex items-center justify-end gap-4 text-xs text-muted">
                      <span>Subtotal:</span>
                      <span className="font-mono">{formatRupiah(activeInvoiceDetail.subtotal)}</span>
                    </div>
                    {activeInvoiceDetail.discount > 0 && (
                      <div className="flex items-center justify-end gap-4 text-xs text-rose-500">
                        <span>Diskon Nota:</span>
                        <span className="font-mono">-{formatRupiah(activeInvoiceDetail.discount)}</span>
                      </div>
                    )}
                    {activeInvoiceDetail.tax > 0 && (
                      <div className="flex items-center justify-end gap-4 text-xs text-muted">
                        <span>Pajak:</span>
                        <span className="font-mono">+{formatRupiah(activeInvoiceDetail.tax)}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-4 text-sm font-bold text-emerald-600 dark:text-emerald-400 pt-1 border-t border-border/60">
                      <span>Total Tagihan:</span>
                      <span className="font-mono text-base">{formatRupiah(activeInvoiceDetail.total)}</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* MODAL IMPORT PEMBELIAN */}
      {showImportModal &&
        createPortal(
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) resetImportModal();
          }}
        >
          <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-[28px] liquid-glass-modal p-6 space-y-4 overflow-y-auto">
            {/* Header Modal */}
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-foreground">
                  {previewData ? "🔍 Pratinjau & Deteksi Duplikat Pembelian" : "📥 Import Faktur / Nota Pembelian"}
                </span>
                {previewData && (
                  <span className="text-[11px] font-mono bg-surface-subtle text-muted px-2 py-0.5 rounded border border-border/60">
                    Langkah 2 dari 2: Verifikasi
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={resetImportModal}
                className="text-muted hover:text-foreground text-sm p-1 rounded-md hover:bg-surface-hover transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Error Message */}
            {importError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {importError}
              </div>
            )}

            {/* STEP 1: FILE / TEXT INPUT */}
            {!previewData && (
              <form onSubmit={handleCheckDuplicates} className="space-y-4">
                <p className="text-xs text-muted leading-relaxed">
                  Unggah file export faktur pembelian (.xlsx / .xls / .csv) atau salin teks data tabel dari POS. Sistem akan otomatis mendeteksi apakah data faktur sudah pernah diimpor untuk mencegah duplikasi (terinput 2x).
                </p>

                {/* Import Tabs */}
                <div className="inline-flex rounded-lg bg-surface-subtle p-1 border border-border/60">
                  <button
                    type="button"
                    onClick={() => setImportTab("file")}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                      importTab === "file" ? "bg-surface text-foreground shadow-xs" : "text-muted hover:text-foreground"
                    }`}
                  >
                    📁 Unggah File Excel / CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab("paste")}
                    className={`px-3 py-1 text-xs font-semibold rounded-md transition-all ${
                      importTab === "paste" ? "bg-surface text-foreground shadow-xs" : "text-muted hover:text-foreground"
                    }`}
                  >
                    📋 Salin &amp; Tempel Teks CSV
                  </button>
                </div>

                {importTab === "file" ? (
                  <div>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        setImportFile(e.target.files?.[0] || null);
                        setImportError(null);
                      }}
                      className="w-full rounded-lg border border-border/80 bg-surface-subtle p-3 text-xs text-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-accent file:text-accent-foreground hover:file:bg-accent-hover cursor-pointer"
                    />
                    {importFile && (
                      <p className="text-[11px] text-muted mt-1.5">
                        File terpilih: <strong>{importFile.name}</strong> ({Math.round(importFile.size / 1024)} KB)
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <textarea
                      rows={6}
                      value={importText}
                      onChange={(e) => {
                        setImportText(e.target.value);
                        setImportError(null);
                      }}
                      placeholder="Tempel baris data CSV faktur pembelian di sini..."
                      className="w-full rounded-lg border border-border/80 bg-surface-subtle p-3 text-xs font-mono text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60">
                  <button
                    type="button"
                    onClick={resetImportModal}
                    className="rounded-lg border border-border/80 bg-surface px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={previewLoading || (importTab === "file" ? !importFile : !importText.trim())}
                    className="rounded-lg bg-accent text-accent-foreground px-4 py-1.5 text-xs font-semibold hover:bg-accent-hover disabled:opacity-50 transition-colors shadow-xs inline-flex items-center gap-1.5"
                  >
                    {previewLoading ? "🔍 Memeriksa Data & Duplikat..." : "🔍 Periksa Data & Cek Duplikat"}
                  </button>
                </div>
              </form>
            )}

            {/* STEP 2: PREVIEW & DUPLICATE DETECTION RESULT */}
            {previewData && (
              <div className="space-y-4">
                {/* File info banner */}
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-surface-subtle border border-border/70 text-xs">
                  <div>
                    <span className="text-muted">Nama Sumber: </span>
                    <strong className="text-foreground">{previewData.filename}</strong>
                  </div>
                  <div>
                    <span className="text-muted">Periode Data: </span>
                    <span className="font-mono font-medium text-foreground">
                      {previewData.periodStart && previewData.periodEnd
                        ? previewData.periodStart === previewData.periodEnd
                          ? formatDate(previewData.periodStart)
                          : `${formatDate(previewData.periodStart)} – ${formatDate(previewData.periodEnd)}`
                        : "-"}
                    </span>
                  </div>
                </div>

                {/* 4 Metric Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl border border-border/80 bg-surface-subtle/50 p-3">
                    <div className="text-[11px] text-muted font-medium">Total Faktur</div>
                    <div className="text-lg font-bold font-mono text-foreground mt-0.5">
                      {formatNumber(previewData.totalInvoices)}
                    </div>
                    <div className="text-[10px] text-muted">{formatNumber(previewData.totalItems)} baris item</div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">✨ Faktur Baru</div>
                    <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {formatNumber(previewData.newCount)}
                    </div>
                    <div className="text-[10px] text-emerald-700/80 dark:text-emerald-400/80">Siap diimpor</div>
                  </div>
                  <div
                    className={`rounded-xl border p-3 ${
                      previewData.duplicateCount > 0
                        ? "border-amber-500/40 bg-amber-500/10"
                        : "border-border/80 bg-surface-subtle/50"
                    }`}
                  >
                    <div
                      className={`text-[11px] font-medium ${
                        previewData.duplicateCount > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted"
                      }`}
                    >
                      ⚠️ Sudah Terdaftar
                    </div>
                    <div
                      className={`text-lg font-bold font-mono mt-0.5 ${
                        previewData.duplicateCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"
                      }`}
                    >
                      {formatNumber(previewData.duplicateCount)}
                    </div>
                    <div className="text-[10px] text-muted">
                      {previewData.duplicateCount > 0 ? "Faktur duplikat" : "Tidak ada duplikat"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-surface-subtle/50 p-3">
                    <div className="text-[11px] text-muted font-medium">Total Nilai Belanja</div>
                    <div className="text-xs font-bold font-mono text-foreground mt-1 truncate">
                      {formatRupiah(previewData.totalSpend)}
                    </div>
                    <div className="text-[10px] text-muted">Rupiah</div>
                  </div>
                </div>

                {/* Duplicate Detection Alert & Options */}
                {previewData.duplicateCount > 0 ? (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <span className="text-lg leading-none mt-0.5">⚠️</span>
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold text-amber-800 dark:text-amber-300">
                          {previewData.newCount === 0
                            ? `PERINGATAN: Seluruh faktur (${previewData.duplicateCount} nota) sudah pernah diimpor!`
                            : `Terdeteksi ${previewData.duplicateCount} faktur sudah ada di sistem database!`}
                        </h4>
                        <p className="text-[11px] text-amber-700 dark:text-amber-400/90 leading-relaxed">
                          Nomor faktur di bawah ini telah terdaftar di database. Sistem mendeteksi adanya potensi impor data ganda (double-counting). Pilih opsi penanganan di bawah ini:
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1 border-t border-amber-500/20">
                      <label
                        htmlFor="dup-mode-skip"
                        aria-label="Lewati Faktur Duplikat"
                        className={`flex items-start gap-3 p-2.5 rounded-lg border transition-all cursor-pointer ${
                          duplicateMode === "skip"
                            ? "border-emerald-500/60 bg-emerald-500/10 shadow-xs"
                            : "border-border/80 bg-surface/80 hover:bg-surface"
                        }`}
                      >
                        <input
                          id="dup-mode-skip"
                          type="radio"
                          name="duplicateMode"
                          value="skip"
                          checked={duplicateMode === "skip"}
                          onChange={() => setDuplicateMode("skip")}
                          className="mt-0.5 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="block space-y-0.5">
                          <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                            <span>✅ Lewati Faktur Duplikat (Rekomendasi Aman)</span>
                          </span>
                          <span className="block text-[11px] text-muted leading-relaxed">
                            {previewData.newCount > 0
                              ? `Hanya ${previewData.newCount} faktur baru yang akan diimpor. Sebanyak ${previewData.duplicateCount} faktur yang sudah ada tidak akan diubah atau digandakan.`
                              : `Semua ${previewData.duplicateCount} faktur sudah ada di database. Tidak ada data baru yang akan diimpor.`}
                          </span>
                        </span>
                      </label>

                      <label
                        htmlFor="dup-mode-overwrite"
                        aria-label="Timpa atau Perbarui Faktur Lama"
                        className={`flex items-start gap-3 p-2.5 rounded-lg border transition-all cursor-pointer ${
                          duplicateMode === "overwrite"
                            ? "border-amber-500/60 bg-amber-500/10 shadow-xs"
                            : "border-border/80 bg-surface/80 hover:bg-surface"
                        }`}
                      >
                        <input
                          id="dup-mode-overwrite"
                          type="radio"
                          name="duplicateMode"
                          value="overwrite"
                          checked={duplicateMode === "overwrite"}
                          onChange={() => setDuplicateMode("overwrite")}
                          className="mt-0.5 text-amber-600 focus:ring-amber-500"
                        />
                        <span className="block space-y-0.5">
                          <span className="block text-xs font-bold text-foreground">
                            ⚠️ Timpa / Perbarui Faktur Lama yang Sudah Ada
                          </span>
                          <span className="block text-[11px] text-muted leading-relaxed">
                            Perbarui {previewData.duplicateCount} faktur lama dengan data item dan nilai baru dari file ini.
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    <span className="text-base">✅</span>
                    <span>
                      Aman! Tidak ditemukan data duplikat. Seluruh <strong>{previewData.newCount} faktur</strong> adalah data baru dan siap diimpor.
                    </span>
                  </div>
                )}

                {/* Collapsible: Duplicates List */}
                {previewData.duplicateCount > 0 && (
                  <div className="rounded-xl border border-border/80 bg-surface overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowDuplicateList(!showDuplicateList)}
                      className="w-full flex items-center justify-between p-3 text-xs font-semibold text-foreground bg-surface-subtle/50 hover:bg-surface-subtle transition-colors"
                    >
                      <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <span>📋 Rincian {previewData.duplicates.length} Faktur yang Sudah Terdaftar di Sistem</span>
                      </span>
                      <span className="text-muted text-[11px]">{showDuplicateList ? "▲ Sembunyikan" : "▼ Tampilkan"}</span>
                    </button>
                    {showDuplicateList && (
                      <div className="max-h-56 overflow-y-auto border-t border-border/80 p-2">
                        <table className="w-full text-[11px]">
                          <thead className="bg-surface-subtle/70 text-muted border-b border-border/60 sticky top-0">
                            <tr>
                              <th className="px-2 py-1.5 text-left">No Faktur</th>
                              <th className="px-2 py-1.5 text-left">Tanggal</th>
                              <th className="px-2 py-1.5 text-left">Suplier</th>
                              <th className="px-2 py-1.5 text-left">Cabang</th>
                              <th className="px-2 py-1.5 text-right">Nilai Faktur</th>
                              <th className="px-2 py-1.5 text-left">Riwayat Upload Sebelumnya</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40 font-mono">
                            {previewData.duplicates.map((d) => (
                              <tr key={d.invoiceNumber} className="hover:bg-surface-hover/50">
                                <td className="px-2 py-1.5 font-bold text-foreground">{d.invoiceNumber}</td>
                                <td className="px-2 py-1.5 text-muted">{d.date}</td>
                                <td className="px-2 py-1.5 font-sans text-foreground">{d.vendor}</td>
                                <td className="px-2 py-1.5 font-sans text-muted">{d.outletName}</td>
                                <td className="px-2 py-1.5 text-right text-foreground font-semibold">
                                  {formatRupiah(d.total)}
                                </td>
                                <td className="px-2 py-1.5 font-sans text-muted text-[10px]">
                                  {d.existingBatch ? (
                                    <span>
                                      Diimpor {formatDate(d.existingBatch.uploadedAt)} ({d.existingBatch.filename})
                                    </span>
                                  ) : (
                                    <span>Sudah tersimpan di database</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible: New Invoices Sample */}
                {previewData.newCount > 0 && (
                  <div className="rounded-xl border border-border/80 bg-surface overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowNewList(!showNewList)}
                      className="w-full flex items-center justify-between p-3 text-xs font-semibold text-foreground bg-surface-subtle/50 hover:bg-surface-subtle transition-colors"
                    >
                      <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <span>✨ Sampel Faktur Baru ({Math.min(previewData.newSample.length, previewData.newCount)} dari {previewData.newCount} nota)</span>
                      </span>
                      <span className="text-muted text-[11px]">{showNewList ? "▲ Sembunyikan" : "▼ Tampilkan"}</span>
                    </button>
                    {showNewList && (
                      <div className="max-h-56 overflow-y-auto border-t border-border/80 p-2">
                        <table className="w-full text-[11px]">
                          <thead className="bg-surface-subtle/70 text-muted border-b border-border/60 sticky top-0">
                            <tr>
                              <th className="px-2 py-1.5 text-left">No Faktur</th>
                              <th className="px-2 py-1.5 text-left">Tanggal</th>
                              <th className="px-2 py-1.5 text-left">Suplier</th>
                              <th className="px-2 py-1.5 text-left">Cabang</th>
                              <th className="px-2 py-1.5 text-right">Item</th>
                              <th className="px-2 py-1.5 text-right">Nilai Faktur</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/40 font-mono">
                            {previewData.newSample.map((n) => (
                              <tr key={n.invoiceNumber} className="hover:bg-surface-hover/50">
                                <td className="px-2 py-1.5 font-bold text-foreground">{n.invoiceNumber}</td>
                                <td className="px-2 py-1.5 text-muted">{n.date}</td>
                                <td className="px-2 py-1.5 font-sans text-foreground">{n.vendor}</td>
                                <td className="px-2 py-1.5 font-sans text-muted">{n.outletName}</td>
                                <td className="px-2 py-1.5 text-right text-muted">{n.itemsCount}</td>
                                <td className="px-2 py-1.5 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {formatRupiah(n.total)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Buttons */}
                <div className="flex items-center justify-between pt-3 border-t border-border/60">
                  <button
                    type="button"
                    onClick={handleBackToInput}
                    disabled={importBusy}
                    className="rounded-lg border border-border/80 bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
                  >
                    ← Ganti File / Kembali
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetImportModal}
                      disabled={importBusy}
                      className="rounded-lg border border-border/80 bg-surface px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleImportSubmit}
                      disabled={importBusy || (duplicateMode === "skip" && previewData.newCount === 0)}
                      className="rounded-lg bg-accent text-accent-foreground px-4 py-1.5 text-xs font-semibold hover:bg-accent-hover disabled:opacity-50 transition-colors shadow-xs"
                    >
                      {importBusy
                        ? "Mengimpor Data..."
                        : duplicateMode === "skip"
                        ? previewData.newCount > 0
                          ? `Konfirmasi & Impor ${previewData.newCount} Faktur Baru`
                          : "Semua Duplikat Dilewati (0 Baru)"
                        : `Konfirmasi & Timpa Semua (${previewData.totalInvoices} Faktur)`}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
