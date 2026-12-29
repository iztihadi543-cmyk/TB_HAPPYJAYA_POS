# 04. Rancangan UI/UX & Panduan Implementasi Visual — POS TB Happy Jaya

Dokumen ini menjadi panduan antarmuka (*User Interface*) dan pengalaman pengguna (*User Experience*) untuk aplikasi desktop **Electron + React + TypeScript + Tailwind CSS + Zustand** yang dioptimalkan khusus untuk **pemilik toko lanjut usia (senior-friendly)**.

---

## 1. Prinsip Desain & Sistem Visual (Senior-Friendly)

### A. Prinsip Utama
1. **1 Aktor (Pemilik / Kasir):** Semua 9 menu utama tampil langsung di sidebar kiri tanpa pemisahan tampilan kasir vs admin.
2. **Ramah Mata & Anti Salah Klik:**
   - Ukuran font minimal **`16px`** untuk seluruh label, input, dan isi tabel (dilarang teks mikro `11px–13px`).
   - Tinggi tombol dan input minimal **`48px–56px`** dengan jarak yang lega.
   - **Dilarang tombol ikon saja (*no icon-only buttons*):** Seluruh tombol wajib menampilkan teks Bahasa Indonesia sehari-hari yang jelas (`Ubah`, `Hapus`, `Terima Cicilan`, `Buat PO`, `Mulai Kirim`, `BAYAR & CETAK NOTA`).
3. **Tanpa Pop-up PIN Admin:** Aksi sensitif (*Void*, Retur, *Stock Opname*, Hapus) menggunakan **Dialog Konfirmasi Merah + Kolom Alasan Wajib**.
4. **Cepat & Ramah Keyboard:** Halaman POS mendukung pintasan keyboard (`F2` fokus cari barang, `F4` toggle Eceran/Reseller, `F8` buka modal Bayar, `Esc` tutup modal).
5. **Dukungan Angka Desimal & Satuan Curah:** Input kuantitas (`qty`) menerima angka desimal hingga 3 digit (misal `0,5`, `1,5`, `2,25`) dengan tombol stepper `-` / `+` besar dan dropdown konversi satuan.
6. **Gaya Datar & Bersih (Tanpa Kesan AI):** Tanpa gradasi, tanpa *glassmorphism*, tanpa bayangan tebal, dan tanpa grafik kompleks yang membingungkan.

### B. Palet Warna & Tipografi (WCAG AAA)
| Elemen | Warna (Hex) | Penggunaan |
| :--- | :--- | :--- |
| **Sidebar Gelap** | `#0F172A` | Sidebar navigasi kiri (`240px`, teks putih `16px`, tinggi menu `52px`) |
| **Background Canvas** | `#F1F5F9` | Latar belakang utama halaman |
| **Surface / Card** | `#FFFFFF` (border `1.5px #CBD5E1`) | Kartu ringkasan, tabel, panel keranjang (`radius 8px`) |
| **Teks Utama** | `#0F172A` | Seluruh teks judul, tabel, dan nominal |
| **Primary (Biru Tua)** | `#1D4ED8` | Menu aktif, tombol aksi utama (`+ Tambah Barang`, `Terima Cicilan`) |
| **Success (Hijau Tua)** | `#15803D` | Tombol `BAYAR & CETAK NOTA`, status `Aman` / `Lunas` / `Kasir Buka` |
| **Warning (Oranye/Amber)** | `#B45309` | Status `Hampir habis`, `Bon / Tempo`, `Menunggu barang` |
| **Danger (Merah Solid)** | `#DC2626` | Status `Stok habis` / `Batal`, tombol `Hapus` / `Void` |

- **Tipografi:** `Inter` dengan `tabular-nums` rata kanan untuk seluruh nominal Rupiah dan stok desimal.

---

## 2. Indeks Lengkap 48 Layar Desain Final (`docs/ui-screens/`)

Folder `docs/ui-screens/` berisi **48 file JPG** lengkap hasil desain final (termasuk komponen, 30 layar utama/modal, dan seluruh state tab/dialog interaktif) yang menjadi *Source of Truth* visual saat membangun frontend:

### A. Design System, Masuk & Beranda
| File di `docs/ui-screens/` | Keterangan |
| :--- | :--- |
| `Components.jpg` | Pustaka komponen UI (tombol, badge, input, kartu, tabel) |
| `08 Login.jpg` | Layar Login lokal |
| `09 Buka Shift.jpg` | Layar Buka Shift Kasir (input modal awal laci) |
| `02 Beranda.jpg` | Beranda ringkas (4 kartu + stok menipis + bon jatuh tempo) |

### B. Kasir / POS & Pembayaran
| File di `docs/ui-screens/` | Keterangan |
| :--- | :--- |
| `01 Kasir POS.jpg` | Layar Kasir utama (grid 3 kolom + nota belanja + tombol `+ Barang Baru`) |
| `18 Modal Tambah Barang Cepat.jpg` | Modal *Quick Add Product* langsung dari layar POS |
| `04 Bayar - Tunai.jpg` | Modal pembayaran Tunai (tombol *quick cash* dibuat dinamis saat coding) |
| `05 Bayar - Transfer.jpg` | Modal pembayaran Transfer + upload bukti opsional |
| `06 Bayar - QRIS.jpg` | Modal pembayaran QRIS + upload bukti opsional |
| `07 Bayar - Tempo.jpg` | Modal pembayaran Bon/Tempo (wajib pilih pelanggan & jatuh tempo) |
| `17 Pembayaran Berhasil.jpg` | Konfirmasi transaksi selesai + Cetak Ulang Nota + Transaksi Baru |

### C. Daftar Barang, Kategori & Ekspor CSV
| File di `docs/ui-screens/` | Keterangan |
| :--- | :--- |
| `03 Daftar Barang.jpg` | Master produk, filter kategori/stok, tombol Ekspor CSV |
| `10 Ekspor CSV.jpg` | Modal konfirmasi Ekspor Daftar Barang ke CSV |
| `19 Modal Tambah-Ubah Barang.jpg` | Modal Ubah Barang (Tab Info & Foto) *(nama file disanitasi dari `/` ke `-`)* |
| `19a Modal Tambah Barang.jpg` | Modal Tambah Barang Baru (Tab Info & Foto) |
| `19b Konversi Satuan.jpg` | Tab Konversi Satuan (saat Ubah Barang) |
| `19c Riwayat Harga.jpg` | Tab Riwayat Harga (saat Ubah Barang) |
| `19d Konversi Satuan (Barang Baru).jpg` | Tab Konversi Satuan (state Barang Baru) |
| `19e Riwayat Harga (Barang Baru).jpg` | Tab Riwayat Harga (state Barang Baru) |
| `20 Modal Atur Kategori.jpg` | Modal pengelolaan kategori barang |
| `20a Dialog Konfirmasi Hapus.jpg` | Dialog konfirmasi hapus barang berwarna merah (tanpa PIN) |

### D. Pelanggan & Bon, Stok & Retur, Kulakan PO, Pengiriman, Tutup Kasir
| File di `docs/ui-screens/` | Keterangan |
| :--- | :--- |
| `11 Pelanggan & Bon.jpg` | Daftar pelanggan, sisa bon, status jatuh tempo |
| `21 Modal Terima Cicilan Bon.jpg` | Modal terima cicilan bon (contoh Pak Budi) |
| `21a Modal Terima Cicilan Bon (CV Maju Jaya).jpg` | Variasi modal terima cicilan bon pelanggan reseller |
| `22 Modal Tambah Pelanggan.jpg` | Modal tambah pelanggan baru (Eceran / Reseller) |
| `12 Stok & Retur.jpg` | Tab Peringatan Stok & tombol Sesuaikan Stok / Catat Retur |
| `23 Stok & Retur - Tab Mutasi Stok.jpg` | Tab Mutasi Stok (kartu stok kronologis masuk/keluar) |
| `23a Stok & Retur - Tab Riwayat Retur.jpg` | Tab Riwayat Retur |
| `24 Modal Sesuaikan Stok (Opname).jpg` | Modal Stock Opname dengan alasan wajib (tanpa PIN) |
| `24a Modal Catat Retur.jpg` | Modal pencatatan retur barang dengan alasan wajib |
| `13 Kulakan PO.jpg` | Daftar PO pemasok (kolom Jumlah Barang tanpa harga modal) |
| `25 Modal Terima Barang PO.jpg` | Modal penerimaan barang PO (qty dipesan vs diterima, tanpa harga) |
| `14 Pengiriman.jpg` | Jadwal pengiriman kurir toko & update status kirim |
| `26 Modal Konfirmasi Tiba.jpg` | Modal konfirmasi barang tiba + upload foto bukti terima opsional |
| `15 Tutup Kasir.jpg` | Rekonsiliasi uang fisik laci (Modal Awal + Tunai - Pengeluaran) |
| `26a Modal Catat Pengeluaran Laci.jpg` | Modal catat pengeluaran operasional kecil dari laci kasir |

### E. Laporan (Ringkasan, Rekap Barang Bulanan, Riwayat Transaksi, Riwayat Shift)
| File di `docs/ui-screens/` | Keterangan |
| :--- | :--- |
| `16 Laporan.jpg` | Tab Ringkasan penjualan per metode bayar & rekap penerimaan |
| `27 Laporan - Tab Rekap Barang.jpg` | Tab Rekap Keluar Masuk Barang per bulan + total stok sekarang |
| `27a Rekap Barang - Hanya Barang Bergerak.jpg` | State filter aktif "Hanya barang yang bergerak bulan ini" |
| `27b Modal Ekspor Rekap Barang.jpg` | Modal konfirmasi ekspor Rekap Barang ke CSV |
| `27c Filter Bulan.jpg` | State dropdown pemilih Bulan |
| `27d Filter Tahun.jpg` | State dropdown pemilih Tahun |
| `28 Laporan - Tab Riwayat Transaksi.jpg` | Tab daftar nota selesai (Cetak Ulang & Batalkan/Void) |
| `28a Dialog Cetak Ulang Nota.jpg` | Dialog konfirmasi cetak ulang nota ke printer thermal |
| `28b Riwayat Transaksi - Nota Dibatalkan.jpg` | State tabel setelah nota dibatalkan (badge Dibatalkan) |
| `29 Dialog Konfirmasi Void.jpg` | Dialog konfirmasi Void nota (tanpa PIN Admin, wajib isi alasan) |
| `29a Dialog Konfirmasi Void - Alasan Terisi.jpg` | State tombol merah aktif setelah alasan Void terisi |
| `30 Laporan - Tab Riwayat Shift.jpg` | Tab riwayat tutup kasir & selisih kas per shift |

---

## 3. Spesifikasi Perilaku Khusus Saat Implementasi Kode

1. **Tombol *Quick Cash* Dinamis (`04 Bayar - Tunai`):**
   - Tombol nominal cepat di sebelah `Uang pas` **jangan di-hardcode** `50.000 / 100.000 / 200.000` jika total belanja lebih besar dari nominal tersebut.
   - Buat dinamis mengikuti total bayar (misal total Rp 696.000 otomatis menawarkan `Uang pas`, `700.000`, `750.000`, `800.000`, atau tombol penambah `+50.000`, `+100.000`, `+200.000`).
2. **Stepper Qty & Diskon di Kasir (`01 Kasir POS`):**
   - Pastikan tombol kiri adalah minus (`-`) dan tombol kanan adalah plus (`+`).
   - Dukung toggle `Harga Eceran` / `Harga Reseller` serta input `Diskon (Rp)` untuk potongan harga pelanggan.
3. **Ekspor Daftar Barang ke CSV (`GET /api/products/export`):**
   - Mengikuti filter aktif (`search`, `category_id`, `low_stock`), menyertakan **UTF-8 BOM (`\uFEFF`)** agar rapi di Microsoft Excel, nama file `daftar-barang-tb-happy-jaya-YYYY-MM-DD.csv`.
   - Kolom: `Nama Barang`, `Kategori`, `Merek`, `Lokasi Rak`, `Satuan Dasar`, `Stok Saat Ini`, `Stok Minimum`, `Harga Eceran`, `Harga Reseller`, `Min Qty Reseller`.
4. **Rekap Keluar Masuk Barang Per Bulan (`GET /api/reports/stock-summary` & `/export`):**
   - Memakai data `stock_movements` dan `products` (tanpa ubah schema Prisma).
   - Mendukung dropdown **Bulan & Tahun** (default bulan berjalan), pencarian barang, dan toggle **Hanya barang yang bergerak bulan ini**.
   - Kolom tabel: `Nama Barang` | `Total Masuk` (teks hijau `+ ...`) | `Total Keluar` (teks merah `- ...`) | `Total Stok Sekarang` (tebal, langsung dari `products.stok_saat_ini`).
   - Ekspor CSV juga wajib menyertakan **UTF-8 BOM (`\uFEFF`)**.
