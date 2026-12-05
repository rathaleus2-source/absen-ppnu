# PRD: Web Absensi Santri PPNU v2.0
**Product Requirements Document (Dokumen Spesifikasi Produk)**  
*Dokumen Arsitektur & Spesifikasi Rekayasa Ulang Menyeluruh (Modular Clean Architecture)*

---

## 📌 1. Ringkasan Eksekutif & Latar Belakang (Executive Summary)

### 1.1 Masalah Saat Ini (v1.0 Monolitik)
Aplikasi presensi santri yang aktif saat ini (`web absen/index.html`) telah berjalan dengan baik secara fungsional. Namun, secara arsitektur:
- **Monolitik 3.000+ Baris:** Seluruh manipulasi DOM, listener Firebase Realtime Database, kalkulasi jam cutoff WIB, modal admin, dan logika tabel spreadsheet digabung dalam satu file HTML raksasa.
- **Risiko Regresi Tinggi:** Memperbaiki satu bagian kode berisiko merusak bagian lain secara tidak sengaja (misalnya fungsi simpan Subuh yang sempat menimpa sesi berikutnya dengan status Alpha prematur).
- **Keterbatasan Kinerja Mobile:** Rendernya ribuan cell tabel pada perangkat smartphone pengurus rentan menyebabkan *layout thrashing* atau lag jika tidak dioptimasi secara modular.

### 1.2 Tujuan Web Absensi v2.0
- **Struktur Modular Bersih:** Meniru keteraturan sistem `wifi-santri` dengan memisahkan kode ke dalam modul terisolasi (*Separation of Concerns*).
- **Kepatuhan Penuh Anti-Slop & Refactoring UI:** Desain grounded bertema *Pesantren Heritage Emerald*, tipografi berwibawa (*Plus Jakarta Sans* + *JetBrains Mono* tabular), kontras tajam, bebas dari segala ciri khas template AI generic.
- **Zero Regression (Nol Kerusakan Fitur):** Seluruh aturan pesantren yang sudah berjalan wajib dipertahankan 100% tanpa ada penyimpangan sedikit pun.
- **Folder Baru Terpisah:** Dibangun di direktori baru `app-absensi/` sehingga sistem live di `web absen/` tetap aman dan aktif 24/7.

---

## ⚖️ 2. Aturan Bisnis & Kebijakan Pesantren (Non-Negotiable Business Rules)

### 2.1 Kategori Absensi & Sesi Resmi (Waktu Indonesia Barat / WIB)

| Kategori | Sesi | Rentang Jam Operasional | Jam Cutoff Resmi | Hari Aktif / Pengecualian |
|:---|:---|:---|:---|:---|
| **Asrama Putra** | Subuh | 05:00 - 06:30 WIB | **06:30:00 WIB** | Aktif setiap hari, **LIBUR: Jumat & Minggu** |
| | Malam | 18:30 - 23:00 WIB | **23:00:00 WIB** | Aktif khusus **Kamis malam (Malam Jumat)** & **Jumat malam (Malam Sabtu)** |
| **MDNU Putra** | Sore | 15:00 - 18:00 WIB | **18:00:00 WIB** | **Sabtu & Minggu:** Khusus kelas 1UA<br>**Kamis:** Khusus kelas 2WA |
| | Pel 1 | 18:30 - 19:40 WIB | **19:40:00 WIB** | Aktif harian sesuai jadwal madrasah |
| | Pel 2 | 19:40 - 21:00 WIB | **21:00:00 WIB** | Berganti tepat pukul 19:40:00 WIB |
| | Pel 3 | 21:00 - 22:30 WIB | **22:30:00 WIB** | Aktif harian hingga bubar malam |

### 2.2 Logika Penentuan Status Presensi Live & Jam Scan
1. **Logika Jam Scan yang Ditampilkan (Scan Pertama / Earliest Scan):**
   - Jika santri melakukan scan lebih dari 1 kali dalam rentang sesi yang sama, maka sistem **WAJIB MENAMPILKAN SCAN PERTAMA (TERAWAL)**.
   - *Contoh Kasus:* Santri scan di Sesi Pel 1 dua kali, yaitu pukul `18:50` dan `19:20`. Maka jam yang sah dan dicatat/ditampilkan di tabel adalah **`18:50`**.
2. **Sebelum Cutoff / Sedang Berjalan:**
   - Status santri yang belum scan **WAJIB NETRAL** (simbol strip `-` atau badge `Belum Mulai`).
   - ❌ **DILARANG KERAS** memvonis santri Alpha (`A`) sebelum jam cutoff sesi habis! Santri yang sedang antre di mesin finger tidak boleh dicap merah.
3. **Hadir (`H`):**
   - Berubah menjadi badge hijau dan menampilkan jam scan riil terawal dari mesin ADMS (misal: `05:32`).
4. **Izin (`I`):**
   - Menampilkan badge kuning/amber jika ada rekaman dispensasi dari Google Form / Keamanan.
5. **Alpha (`A`):**
   - HANYA sah menjadi Alpha jika jam saat ini (WIB) **sudah melewati jam cutoff** dan santri tidak memiliki rekaman hadir maupun izin.

### 2.3 Manajemen Data Santri Induk & Izin Keamanan
1. **Data Santri Induk (`absensi_ppnu/dataSantriInduk`):**
   - Mengelola direktori lengkap santri PPNU: PIN, Nama Santri, Kamar, Kelas, dan Status Santri (Mukim, Laju, Kantin, Boyong).
   - Mendukung pencatatan Tanggal Mulai Masuk dan Tanggal Mulai Laju (untuk santri yang baru masuk/pindah status di pertengahan semester).
2. **Sinkronisasi Izin Keamanan (Google Form & Sheets Integration):**
   - Terintegrasi langsung dengan formulir perizinan resmi keamanan pondok (Google Sheets CSV export).
   - Pengurus/asatidz dapat menarik data izin secara live, dan sistem secara otomatis mengonversi status sesi pada tanggal izin terkait menjadi `'I'`.
   - Modul Dispensasi Khusus (`absensi_ppnu/dispensasiSantri`) untuk santri KKN, tugas luar pondok, atau dispensasi asrama/madrasah jangka panjang.

### 2.4 Kebijakan Status Santri (Mukim, Laju, Kantin, & Boyong)
- **Mukim:** Tampil normal di tabel Asrama dan MDNU.
- **Laju:** Bebas dari Asrama (otomatis disembunyikan dari tabel Asrama), namun **tetap tampil dan wajib di MDNU**. Jika santri baru mulai laju di tengah semester, data sebelum tanggal mulai lajunya tetap tercatat.
- **Kantin (Laju Khusus):** Santri mukim yang bertugas di unit kantin pondok diperlakukan setara **Laju** (bebas Asrama / tidak terkena Alpha Asrama), namun **wajib dan tetap tampil di MDNU**.
- **Boyong:** Otomatis disembunyikan dari seluruh tabel (Asrama & MDNU).

### 2.5 Integritas Data Lampau (FREEZE DATA Juli–Oktober 2026)
- 🧊 **DATA JULI - OKTOBER DIKUNCI MUTLAK:**
  - Seluruh rekap kehadiran Juli sampai Oktober untuk semua status (`H`, `I`, `A`) adalah 100% sah dan sesuai rekapan asli pesantren.
  - ❌ **DILARANG** melakukan batch clean, reset, atau mengubah nilai `'A'` lampau. Nilai `'A'` tanpa jam scan di tanggal lampau adalah rekam jejak riil santri yang memang alpa.

---

## 🎨 3. Spesifikasi Desain & Anti-Slop (UI/UX Design System)

Mengacu langsung pada [DESIGN.md](file:///c:/Users/windows/Documents/Shidd/DESIGN.md) dan skill `refactoring-ui` serta `anti-slop`:

### 3.1 Identitas Visual & Palet Warna
- **Nuansa:** *Pesantren Heritage Emerald & Slate* (Mewah, bersih, berwibawa, dan tidak silau).
- **Warna Utama:**
  - Header / Brand: `#064e3b` (Deep Emerald 900)
  - Aksen Interaktif: `#047857` (Emerald 700)
  - Surface Background: `#f8fafc` (Slate 50)
  - Kartu & Tabel: `#ffffff` (Batas border halus `#e2e8f0`)
- **Badge Status Presensi (Jelas & Kontras Tinggi):**
  - **Hadir:** Background `#ecfdf5`, Border `#a7f3d0`, Teks `#047857` (Bold JetBrains Mono).
  - **Izin:** Background `#fffbeb`, Border `#fde68a`, Teks `#b45309`.
  - **Alpha:** Background `#fff1f2`, Border `#fecdd3`, Teks `#e11d48`.
  - **Netral / Belum Scan:** Background `#f1f5f9`, Border `#e2e8f0`, Teks `#64748b`.
  - **Libur:** Background `#f8fafc`, Garis strip kalem `#94a3b8`.

### 3.2 Tipografi & Skala
- **Font UI / Teks Utama:** `'Plus Jakarta Sans', system-ui, sans-serif`
- **Font Numerik / Jam / PIN:** `'JetBrains Mono', monospace` dengan `font-variant-numeric: tabular-nums` (angka sejajar vertikal tanpa bergeser).

### 3.3 Formula Spreadsheet Anti-Gepeng (Hardware-Accelerated)
- ❌ **DILARANG:** `table-layout: fixed; width: 100%` (penyebab header tanggal gepeng di HP).
- ✅ **STANDAR WAJIB:**
  ```css
  table.app-table {
      width: max-content !important;
      min-width: 100% !important;
      table-layout: auto !important;
      border-collapse: separate;
      border-spacing: 0;
  }
  ```
- **Sticky Column:** Kolom No (1), PIN (2), dan Nama Santri (3) terkunci di sisi kiri dengan `position: sticky; z-index: 20` berlatar belakang solid putih.
- **Navigasi Cepat:** Tombol lompat horizontal (`« Awal`, `⇔ Tengah`, `Akhir »`) dan tombol shortcut `📅 Hari Ini`.

---

## 🏗️ 4. Arsitektur Teknis & Struktur Modul (`app-absensi/`)

Proyek dibangun secara modular di dalam direktori `app-absensi/`:

```text
c:\Users\windows\Documents\Shidd\app-absensi/
├── index.html                      # File antarmuka tunggal yang bersih & semantik
├── css/
│   ├── tokens.css                  # Variabel warna HSL/Hex, spasi, shadow, & tipografi
│   ├── components.css              # Styling tombol, modal popup, badge status, & toast
│   └── table.css                   # Formula spreadsheet zero-lag, sticky column, & scroll
├── js/
│   ├── config.js                   # Konfigurasi Firebase Realtime DB & konstanta sesi
│   ├── core/
│   │   ├── time-util.js            # Generator waktu WIB, format tanggal, & hari hijriah
│   │   ├── session-rules.js        # Engine kalkulasi jam cutoff, sesi aktif, & validasi alpa
│   │   ├── santri-filter.js        # Filter status santri (Mukim, Laju, Kantin, Boyong, Kelas)
│   │   └── statistics.js           # Mesin hitung akumulasi Hadir, Izin, Alpha per sesi/bulan
│   ├── services/
│   │   ├── firebase-service.js     # Gateway listener & push data Realtime Database
│   │   ├── auth-service.js         # Autentikasi Admin Cloud terenkripsi (bukan hardcode)
│   │   └── cache-service.js        # Dual-storage offline resilience (localStorage wrapper)
│   └── ui/
│       ├── table-view.js           # DOM renderer spreadsheet berkecepatan tinggi
│       ├── navigation.js           # Kontrol scroll mendatar & tombol lompat tanggal
│       ├── modals.js               # Handler modal Admin, Libur Khusus, Reset Data, & Password
│       └── toast.js                # Notifikasi micro-interaction yang elegan
└── assets/
    └── icons/                      # Asset ikon SVG inline ringan
```

---

## ⚙️ 5. Spesifikasi Fitur Utama v2.0

### 5.1 Mode Tunggal: Spreadsheet Presensi Zero-Lag
- Seluruh antarmuka difokuskan pada format spreadsheet horizontal yang telah terbukti paling disukai pengurus pesantren.
- Tidak ada lagi mode kartu ganda yang memperlambat browser HP.
- Render baris santri secara efisien dengan DOM DocumentFragment untuk meminimalkan *reflow*.

### 5.2 Realtime Sync & Dual-Storage
- Menggunakan Firebase Realtime Database SDK (Compat v9).
- Sinkronisasi instan saat ada santri melakukan scan di mesin fingerprint (VPS mem-push ke Firebase, web langsung menampilkan jam hadir secara live tanpa refresh halaman).
- Penyimpanan cadangan lokal (`localStorage`) otomatis untuk kecepatan load instan saat web pertama kali dibuka.

### 5.3 Pelindung Alpha Prematur (Anti-Premature Alpha Shield)
- Fungsi write/save hasil absensi hanya memutakhirkan sesi yang jamnya **sudah melewati cutoff**.
- Sesi yang belum berjalan atau sedang aktif tidak akan tersentuh patch nilai `'A'` default.

### 5.4 Manajemen Hari Libur & Rekapan
- Modul Libur Khusus untuk menandai hari libur pondok/kegiatan tertentu sehingga santri tidak dianggap alpa pada tanggal tersebut.
- Rekap bulanan otomatis per santri: Total Hadir (`H`), Izin (`I`), dan Alpha (`A`).
- Fitur Ekspor ke file Excel (`.xlsx`) via SheetJS dengan format tabel rapi dan siap cetak.

### 5.5 Panel Keamanan & Admin
- Login Admin dengan kata sandi terverifikasi langsung ke Cloud Firebase.
- Fitur reset absensi (Per Tanggal, Per Bulan, Reset Total) dilindungi kata sandi dan pengetikan kalimat konfirmasi keamanan untuk mencegah kesalahan klik.

---

## 🚀 6. Rencana Eksekusi & Tahapan Pengerjaan (Milestones)

- **Tahap 1: Scaffolding Direktori & Desain Fondasi**
  - Membuat folder `app-absensi/` berserta sub-folder `css/`, `js/core/`, `js/services/`, `js/ui/`.
  - Mengimplementasikan `tokens.css`, `components.css`, dan `table.css` sesuai [DESIGN.md](file:///c:/Users/windows/Documents/Shidd/DESIGN.md).
- **Tahap 2: Core Business Logic (Uji Unit Zero-Regression)**
  - Mengimplementasikan `time-util.js`, `session-rules.js` (cutoff WIB), `santri-filter.js` (Mukim/Laju/Kantin/Boyong), dan `statistics.js`.
  - Menjalankan script validasi node/browser untuk memastikan 100% rumus cocok dengan aturan pesantren.
- **Tahap 3: Service Layer (Firebase & Dual-Storage)**
  - Mengimplementasikan `firebase-service.js`, `auth-service.js`, dan `cache-service.js`.
  - Memastikan listener Firebase terpasang secara aman tanpa kebocoran memori (*memory leak*).
- **Tahap 4: UI Assembly & High-Performance Table View**
  - Mengimplementasikan `index.html`, `table-view.js`, `navigation.js`, `modals.js`, dan `toast.js`.
  - Memverifikasi sticky columns, fast scroll horizontal, dan responsivitas mobile.
- **Tahap 5: Pre-Flight Testing & Live Verification**
  - Verifikasi menyeluruh: cek sinkronisasi live fingerprint, filter Laju/Kantin, ekspor Excel, dan proteksi admin.
  - Menyerahkan hasil pengerjaan kepada pengguna.

---

## 🛡️ 7. Kriteria Penerimaan (Acceptance Criteria)

1. ✅ `web absen/` lama tetap utuh tanpa perubahan apa pun.
2. ✅ Tampilan `app-absensi/` terlihat profesional, berwibawa, bersih, dan bebas dari ciri khas template AI (*Anti-Slop Passed*).
3. ✅ Tidak ada santri yang terkena Alpha sebelum jam cutoff resmi habis.
4. ✅ Santri berstatus Laju dan Kantin bebas dari Asrama namun tetap muncul di MDNU.
5. ✅ Tabel spreadsheet dapat digeser dengan mulus (*60 FPS*) di smartphone tanpa kolom nama gepeng.
6. ✅ Sinkronisasi Firebase berjalan lancar secara real-time.
