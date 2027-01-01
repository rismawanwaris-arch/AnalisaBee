# Proposal Desain: Liquid Glass (Apple macOS Tahoe) untuk AnalisaBEe

**Tanggal:** 2027-01-01  
**Status:** Menunggu Persetujuan  
**Referensi Utama:** Apple Liquid Glass HIG (macOS Tahoe / WWDC 2025)

---

## 1. Tujuan & Latar Belakang (*Intent & Why*)

Mengubah tampilan antarmuka **AnalisaBEe** menjadi estetika **Apple Liquid Glass** (terinspirasi **macOS Tahoe**). Berbeda dari *frosted glass* biasa (yang hanya memakai `backdrop-filter: blur`), *Liquid Glass* memadukan **pemisahan lapisan (*separation of layers*)**, **geometri konsentris (*concentricity*)**, **pembiasan optik (*refraction*)**, **kilau tepi terarah (*directional specular highlight*)**, **tipografi SF Pro**, serta **ikon bergaya SF Symbols** — sambil tetap menjaga fungsi AnalisaBEe sebagai command-center 42 outlet yang padat angka.

---

## 2. Prinsip Inti Apple Liquid Glass yang Diadopsi

1. **Separation of Layers (Pemisahan Lapisan)**
   - Sesuai panduan Apple HIG, *Liquid Glass* digunakan pada **lapisan navigasi, kontrol, dan overlay** (`Sidebar`, `Topbar`, pill filter, segmented control, modal, popover) yang **mengambang di atas konten**.
   - Konten data di bawahnya (KPI card & tabel padat) menggunakan permukaan bersih beropasitas tinggi dengan sudut konsentris dan kedalaman halus — bukan menumpuk kaca transparan berat di setiap sel tabel — sehingga saat konten di-scroll melewati `Topbar` mengambang, warna dan bentuk konten di belakangnya ikut terbias secara alami.
2. **Concentricity (Geometri Konsentris)**
   - Radius sudut elemen dalam mengikuti kelengkungan wadah luarnya (`R_outer = R_inner + padding`): wadah mengambang memakai `rounded-[24px]`–`rounded-[28px]`, kartu memakai `rounded-[20px]`, sedangkan tombol aksi, tab segmented, dan badge memakai bentuk **pill (`rounded-full`)**.
3. **Optical Refraction & Directional Specular Rim**
   - Panel *Liquid Glass* memakai kombinasi:
     - **SVG `<feDisplacementMap>` + `backdrop-filter: blur(...) saturate(1.8)`** (dengan fallback mulus untuk browser non-Chromium) untuk efek pembiasan optik di tepi kaca.
     - **Border kilau terarah (*directional specular highlight*)**: tepi atas & kiri menangkap cahaya paling terang (`rgba(255,255,255,0.75)` di Light / `0.28` di Dark), tepi bawah & kanan lebih lembut, ditambah *inner glow* tipis.
4. **Tipografi (SF Pro / Apple System Stack)**
   - Menggunakan `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", system-ui, sans-serif`.
   - Judul & angka KPI memakai bobot *semibold/bold* dengan *tight tracking* (`-0.025em`) dan `tabular-nums` (angka rapi sejajar tanpa harus memakai `font-mono` yang kaku pada angka KPI besar; `font-mono` tetap dipakai seperlunya pada kode/SKU atau kolom audit).
5. **Ikonografi (SF Symbols Style & Multi-Layered Glass App Icon)**
   - Ikon navigasi dan kontrol memakai garis membulat (`strokeLinecap="round"`, `strokeLinejoin="round"`, `strokeWidth={1.85}`), state aktif menyala di dalam **pill kaca** dengan ikon lebih tebal/berwarna aksen.
   - Logo aplikasi `BE` di `Sidebar` dan `LoginPage` didesain sebagai **ikon kaca berlapis** (*multi-layered glass icon*) dengan kedalaman gradien dan kilau tepi atas.

---

## 3. Goals, Non-Goals, dan Anti-Goals

### Goals
- Menghadirkan estetika *Apple macOS Tahoe Liquid Glass* yang autentik di **Light Mode** (*Frosted Daylight*) dan **Dark Mode** (*Deep Midnight Aurora*) pada seluruh aplikasi: shell utama (`AppLayout`), `LoginPage` / `ForgotPasswordPage`, serta wallboard publik `/papan-poin/*` (`EmployeePointsDashboardPage.tsx`).
- Menyatukan definisi material kaca, tipografi, dan geometri konsentris ke dalam token & utilitas CSS di `src/index.css` serta satu SVG filter global yang ringan.
- Menjaga keterbacaan angka retail 42 outlet tetap tajam dan scroll tabel tetap 60fps.

### Non-Goals
- Mengubah struktur informasi, routing, logika bisnis, query API, atau alur kerja halaman.
- Menambahkan library UI eksternal baru.
- Mengubah tampilan dokumen ekspor/cetak (`.report-paper`).

### Anti-Goals
- **Angka KPI atau tabel sulit dibaca** karena transparansi berlebihan.
- **Ekspor JPEG/WhatsApp `.report-paper` rusak atau buram** karena terkena `backdrop-filter` atau dark mode.
- **Scroll patah-patah** akibat filter SVG/blur dipasang pada setiap baris `<tr>` tabel.

---

## 4. Batasan Teknis (*Constraints*)

1. **Stack Frontend**: React 19 + Vite + Tailwind CSS v4 (`@tailwindcss/vite`), theme toggle via `:root[data-theme="dark"]` di `src/index.css`.
2. **Proteksi `.report-paper` (`html2canvas-pro`)**: Semua gaya di dalam `.report-paper` wajib tetap solid putih, tanpa `backdrop-filter` atau SVG displacement filter, agar hasil ekspor JPEG untuk WhatsApp/print tetap tajam.
3. **Browser Compatibility**: SVG `backdrop-filter: url(#liquid-glass)` bekerja penuh di Chromium (Chrome/Edge/Arc); untuk Safari/Firefox, CSS secara otomatis jatuh mulus ke `backdrop-filter: blur(...) saturate(1.8)` + *directional specular rim* tanpa merusak layout.

---

## 5. Rancangan Arsitektur & Komponen

### 5.1 Kanvas Latar Belakang & Penyesuaian Light / Dark Mode
Efek *liquid glass* membutuhkan latar belakang yang memiliki gradasi halus agar pembiasan kaca terlihat hidup, dengan penyesuaian kontras & kilau terpisah untuk **Light Mode** (*Frosted Daylight*) dan **Dark Mode** (*Deep Midnight Aurora* via `:root[data-theme="dark"]`):

| Elemen / Token | Light Mode (*Frosted Daylight*) | Dark Mode (*Deep Midnight Aurora*) |
|---|---|---|
| **Kanvas Ambient (`fixed`)** | Dasar `#e9eff8` + mesh lembut biru es, lavender, & cyan (`35–45%`) | Dasar `#050814` + aurora redup teal, indigo, & biru malam (`28–42%`) |
| **Teks Utama / Sekunder** | `#0b1220` / `#526075` | `#f5f7fb` / `#9aa7bd` |
| **Aksen Apple (`--accent`)** | `#007aff` (pill aktif `rgba(0,122,255,0.14)`) | `#0a84ff` (pill aktif `rgba(10,132,255,0.22)`) |
| **Liquid Glass Chrome (`--glass-bg`)** | `rgba(255, 255, 255, 0.42)` | `rgba(22, 28, 45, 0.46)` |
| **Kilau Tepi Atas / Kiri (*Specular*)** | Terang crisp (`0.92` atas / `0.65` kiri) | Halus terkendali (`0.34` atas / `0.18` kiri) agar tidak silau |
| **Content Card (`--content-card-bg`)** | `rgba(255, 255, 255, 0.78)` | `rgba(18, 24, 39, 0.72)` |
| **Content Table (`--content-table-bg`)** | `rgba(255, 255, 255, 0.88)` | `rgba(15, 21, 35, 0.84)` |
| **Shadow Kedalaman** | Lembut (`rgba(15,23,42,0.10)`) | Dalam (`rgba(0,0,0,0.52)`) |

### 5.2 Hierarki Material
1. **Liquid Glass Chrome (`liquid-glass-chrome`)** — untuk `Sidebar` mengambang (`rounded-[26px]`), `Topbar` mengambang (`rounded-full` / `rounded-[22px]`), segmented control, dan bar navigasi mobile. Memakai SVG refraction + `blur(24px) saturate(1.8)` + *directional specular rim*.
2. **Liquid Glass Floating Controls & Overlays (`liquid-glass-pill`, `liquid-glass-modal`)** — untuk tombol primer/sekunder pill, filter bar mengambang, `ConfirmDeleteModal`, dan `EmployeeSoldItemsModal`.
3. **Content Surfaces (`glass-surface-card`, `glass-surface-table`)** — untuk `SparkKpiCard`, `StatCard`, wrapper grafik, dan `SortableTable`. Memakai permukaan *elevated translucent* yang bersih & beropasitas tinggi (`~82–90%`) dengan sudut `rounded-[20px]` dan *subtle top highlight*, tanpa blur per baris tabel.

### 5.3 Cakupan Halaman
- **`AppLayout`, `Sidebar`, `Topbar`**: Layout mengambang dengan jarak tepi (`md:p-3.5 md:gap-3.5`), item menu aktif berbentuk *glass pill*, dan `Topbar` mengambang di atas konten yang bisa di-scroll di bawahnya.
- **`SparkKpiCard`, `StatCard`, `SortableTable`, Form Controls**: Tipografi SF Pro `tabular-nums`, badge tren berbentuk *pill*, tabel bersih kontras tinggi, input/select berujung membulat konsentris.
- **`LoginPage` & `ForgotPasswordPage`**: Kartu login *Liquid Glass* dengan ikon `BE` berlapis di atas kanvas ambient.
- **Wallboard Publik `/papan-poin/*` (`EmployeePointsDashboardPage.tsx`)**: Mengadopsi *Liquid Glass* header bar, kartu peringkat `glass-surface-card`, dan leaderboard `glass-surface-table` kontras tinggi agar tetap jelas dibaca dari jarak jauh di TV/tablet outlet.
- **`.report-paper`**: Dikecualikan sepenuhnya (solid terang).

---

## 6. Yang Diserahkan ke Implementasi (*Left to the Builder*)

- Kalibrasi parameter `<feDisplacementMap scale>` dan nilai opasitas RGBA akhir agar optimal di monitor Light/Dark mode.
- Penyeragaman kelas utility pada kartu/panel sekunder di masing-masing halaman (`pages/*`).
- Dukungan `prefers-reduced-transparency` / `prefers-reduced-motion` sebagai fallback aksesibilitas.
