# Sistem Presensi Santri & Asatidz PPNU (`v2.5.1`)

Aplikasi web manajemen dan rekapitulasi presensi **Pondok Pesantren Nurul Ummah (PPNU) Putra**, Kotagede, Yogyakarta.

## 5 Portal Resmi
- **`index.html` / `santri.html`** — **Mading Santri** (terisolasi penuh untuk santri & wali: spreadsheet Asrama/MDNU, Kartu Santri `< 15%`, pemisah Semester 1 / Semester 2 / Gabungan 1 Tahun).
- **`portal.html`** — **Lobi Pengurus** (pintu masuk & status sinkronisasi Cloud).
- **`ustadz.html`** — **Portal Ustadz & Asatidz** (absen santri Pagi/Sore/Pel 1–3, absen mengajar asatidz, Mode Piket).
- **`pengurus.html`** — **Portal Pos Keamanan** (Surat Izin santri, Kontrol `≥ 15%`, Nakal, Takzir).
- **`admin.html`** — **Portal Superadmin** (spreadsheet master, kelola santri, libur, Export Excel, Gembok Arsip & Periode Semester).

## Arsitektur & Struktur Produksi
- **Keamanan & Database:** Firebase Authentication per-peran + Firebase Realtime Database (`absensi_ppnu`) dengan aturan tulis ketat per node.
- **Struktur File:**
  - Root: `README.md`, `index.html`, `santri.html`, `portal.html`, `ustadz.html`, `pengurus.html`, `admin.html`
  - `js/`: `config.js`, `initial-seed.js`, `santri-store.js`, `session-rules.js`, `storage-adapter.js`, `asatidz-schedule.js`
