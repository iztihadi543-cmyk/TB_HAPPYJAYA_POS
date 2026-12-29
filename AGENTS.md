# Konteks Proyek: Aplikasi POS Toko Bangunan Happy Jaya

File ini adalah panduan utama untuk AI coding agent. **Wajib baca file ini, dokumen referensi di folder `docs/`, dan desain visual final di `docs/ui-screens/` sebelum menulis atau mengubah kode.**

## 1. Gambaran Umum Proyek
- **Nama Aplikasi:** POS Toko Bangunan Happy Jaya
- **Tipe:** Aplikasi Desktop Lokal (*100% Offline / Local-First*) di PC Kasir
- **Profil Pengguna:** Pemilik toko yang sudah berumur (lanjut usia) yang mengutamakan keterbacaan tinggi, tombol jelas anti salah klik, dan efisiensi operasional.
- **Aktor / Pengguna:** **Hanya 1 Aktor (Pemilik / Kasir)** dengan akses penuh ke seluruh fitur.
  - **Penting:** Jangan membuat pop-up verifikasi PIN Admin untuk Void, Retur, atau Stock Opname. Ganti dengan **Dialog Konfirmasi Merah + Input Alasan Wajib** agar operasional cepat namun tetap tercatat di `audit_logs`.
  - Kolom `void_approved_by` dan `approved_by` di database tetap diisi otomatis oleh backend menggunakan `user_id` akun yang sedang login.

## 2. Tech Stack & Batasan Teknis Wajib
- **Frontend (Desktop):** Electron + React + TypeScript + Tailwind CSS + Zustand
- **Backend (Local API):** Node.js + Express + Zod (validasi input) + Multer (upload foto) + Bcryptjs + JWT Auth
- **ORM:** Prisma **v6** (`backend/prisma/schema.prisma`)
  - **LARANGAN KERAS:** JANGAN upgrade Prisma ke versi 7 atau 8. Tetap gunakan Prisma v6 dan jangan menghapus folder `backend/prisma/migrations`.
- **Database:** MySQL 8 (`happy_jaya_pos`) — 19 tabel sudah dimigrasi (termasuk kolom opsional `foto_url` pada `products`) dan di-*seed* (akun awal: `admin` / `admin123`).
- **Hardware:** Printer Thermal Nota (ESC/POS via USB), diakses melalui **Electron Main Process (IPC)** agar cetak langsung tanpa dialog print browser.
- **Penyimpanan File:** Foto produk (`backend/uploads/products/`), bukti transfer/QRIS, nota kulakan (PO), dan surat jalan disimpan di folder lokal `backend/uploads/` dan diekspos sebagai static file (`http://localhost:5000/uploads/...`). Database hanya menyimpan path/URL relatifnya.

## 3. Aturan Bisnis Khusus Toko Bangunan
1. **Tanpa Harga Modal/Beli:** Sistem hanya mencatat harga jual (`harga_eceran` dan `harga_reseller`). Jangan menambahkan kolom harga beli/HPP pada produk maupun pada Kulakan PO.
2. **Tanpa SKU & Barcode:** Pencarian produk cukup menggunakan `nama`, `category_id`, `lokasi_rak`, atau `merek`. Jangan menambahkan kolom `sku` atau `barcode`.
3. **Dual Harga & Diskon:** Mendukung harga `ECERAN` dan `RESELLER` (opsional syarat `min_qty_reseller`) serta input **Diskon (Rp)** di nota belanja. Setiap perubahan harga master wajib dicatat ke `price_histories`.
4. **Stok Desimal & Konversi Satuan:** Mendukung barang curah/takaran (misal `0,5 kg` paku, `2,5 m` kabel) dengan tipe `Decimal(12, 3)`. Pembelian/penjualan satuan besar (misal `dus`/`roll`) otomatis dikonversi ke `satuan_dasar` melalui tabel `product_units`.
5. **Foto Produk & Tambah Barang Cepat (POS):** Tabel `products` memiliki kolom opsional `foto_url` (`varchar 255`, nullable). Kasir dapat menambah barang baru langsung dari layar POS via modal *Quick Add Product* (`18 Modal Tambah Barang Cepat.jpg`; jika stok awal > 0, otomatis catat ke `stock_movements`).
6. **Ekspor Daftar Barang ke CSV:** Endpoint `GET /api/products/export` mengikuti filter aktif (`search`, `category_id`, `low_stock`), menyertakan **UTF-8 BOM (`\uFEFF`)** agar rapi dibuka di Microsoft Excel, dengan kolom: `Nama Barang, Kategori, Merek, Lokasi Rak, Satuan Dasar, Stok Saat Ini, Stok Minimum, Harga Eceran, Harga Reseller, Min Qty Reseller`.
7. **Rekap Keluar Masuk Barang (Per Bulan & Rentang Tanggal):** Tanpa mengubah schema Prisma, hitung dari tabel `stock_movements` dan `products`:
   - Endpoint `GET /api/reports/stock-summary` (mendukung filter `month`, `year`, atau `start_date`/`end_date`, `search`, `category_id`, serta `only_moved=true`).
   - Hitung per barang: `total_masuk` (`qty_perubahan > 0`), `total_keluar` (`abs(qty_perubahan < 0)`), dan `stok_sekarang` (`products.stok_saat_ini`).
   - Endpoint ekspor CSV `GET /api/reports/stock-summary/export` dengan **UTF-8 BOM (`\uFEFF`)**.
8. **Tombol Quick Cash Dinamis (Pembayaran Tunai):** Pada modal `04 Bayar - Tunai`, tombol nominal cepat di sebelah `Uang pas` wajib bersifat **dinamis mengikuti total bayar** (otomatis menawarkan pembulatan ke atas yang relevan, misal untuk total Rp 696.000 menjadi `700.000`, `750.000`, `800.000` — atau tombol penambah `+50.000`, `+100.000`, `+200.000`).
9. **Atomicity Transaksi:** Setiap perubahan stok (Penjualan, Void, PO diterima, Retur, Stock Opname) wajib dibungkus dalam `prisma.$transaction()` dan selalu mencatat riwayat ke `stock_movements`.

## 4. Standar UI/UX Ramah Pengguna Senior (WAJIB DIPATUHI)
- **Kontras Tinggi & Bersih:** Teks gelap solid (`#0F172A`) di atas kartu putih (`#FFFFFF`) dan canvas abu-abu lembut (`#F1F5F9`) dengan border solid `1.5px #CBD5E1` dan radius `8px`. **Tanpa gradasi, tanpa glassmorphism, tanpa bayangan tebal.**
- **Tipografi Besar:** Font minimal **`16px`** untuk semua teks, label, dan isi tabel; `18px–20px` bold untuk tombol/input; `28px–34px` extra-bold `tabular-nums` untuk total dan nominal Rupiah.
- **Target Klik Lega:** Tinggi tombol dan input minimal **`48px–56px`** dengan jarak yang jelas antar elemen.
- **Dilarang Tombol Ikon Saja:** Setiap tombol wajib memiliki label teks Bahasa Indonesia sehari-hari yang jelas (misal `Ubah`, `Hapus`, `Terima Cicilan`, `Buat PO`, `BAYAR & CETAK NOTA`).
- **Layout Sederhana:** Katalog POS memakai grid **3 kolom besar** dengan foto produk; Beranda ringkas tanpa grafik rumit.

## 5. Referensi Dokumentasi & Desain Visual Final
Baca dokumen yang sesuai sebelum mengerjakan fitur terkait:
- **Arsitektur Sistem & Koneksi:** `docs/01-arsitektur.md`
- **ERD & Struktur 19 Tabel MySQL:** `docs/02-erd-database.md`
- **Alur Proses Sistem (Use Case, POS, Void, PO, Retur, Cicilan, Tutup Kasir):** `docs/03-alur-proses.md`
- **Rancangan UI/UX & Indeks Lengkap 48 Layar:** `docs/04-ui-ux.md`
- **Desain Visual Final (Source of Truth):** `docs/ui-screens/` (**48 file JPG**: `Components.jpg`, layar `01`–`30`, serta seluruh modal & state interaksi `19a`–`19e`, `20a`, `21a`, `23a`, `24a`, `26a`, `27a`–`27d`, `28a`–`28b`, `29a`). Wajib cocokkan warna, ukuran font, jarak tombol, dan tata letak dengan gambar di folder ini, serta pastikan:
  1. Stepper kuantitas kanan di `01 Kasir POS` selalu berfungsi sebagai tombol tambah (`+`).
  2. `13 Kulakan PO` dan `25 Modal Terima Barang PO` menampilkan `Jumlah Barang` tanpa kolom harga modal/beli.
  3. `15 Tutup Kasir` menghitung `Modal Awal + Penjualan Tunai - Pengeluaran Laci = Target Uang Laci` dengan modal `26a Modal Catat Pengeluaran Laci`.
  4. `16 Laporan` memuat 4 tab lengkap: `Ringkasan`, `Rekap Barang` (`27`–`27d`), `Riwayat Transaksi` (`28`–`29a`), dan `Riwayat Shift` (`30`).

## 6. Konvensi Struktur Folder
- **Backend (`backend/src/`):**
  - `src/lib/prisma.js` — Singleton Prisma Client
  - `src/middlewares/` — Middleware autentikasi JWT, upload Multer, & error handler
  - `src/routes/` — Routing REST API (`/api/auth`, `/api/products`, `/api/transactions`, `/api/reports`, dll.)
  - `src/controllers/` — Logika bisnis + validasi skema Zod
- **Frontend (`frontend/src/` — Electron + React + TS):**
  - `src/pages/` — Halaman utama (`Login`, `Dashboard`, `Pos`, `Products`, `Customers`, `Inventory`, `Purchases`, `Deliveries`, `Shift`, `Reports`)
  - `src/components/` — Komponen UI reusable (Sidebar, Modal Konfirmasi Tanpa PIN, Modal Quick Add Product, Format Rupiah/Desimal, Upload Foto/Bukti)
  - `src/stores/` — State management Zustand (`useAuthStore`, `useCartStore`, `useShiftStore`)
  - `src/services/` — HTTP client ke `http://localhost:5000/api`
  - `electron/main.ts` & `electron/preload.ts` — IPC handler untuk cetak nota thermal (ESC/POS) langsung ke printer USB
