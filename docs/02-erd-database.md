# 02. Struktur Database & ERD — `happy_jaya_pos`

Database menggunakan **MySQL 8** dengan **19 tabel** yang dikelola melalui `backend/prisma/schema.prisma` (Prisma v6).

## Catatan Desain (Versi 1 Aktor: Pemilik / Kasir)
- **Tidak ada harga modal/beli** pada tabel produk maupun pembelian.
- **Tidak ada kolom SKU/Barcode** pada tabel `products`.
- **1 Aktor (Akses Penuh):** Tabel `users` tetap menyimpan akun utama (`role: ADMIN`). Kolom `pin_hash` bersifat opsional dan tidak digunakan untuk pop-up otorisasi. Kolom `void_approved_by` dan `approved_by` diisi otomatis oleh backend menggunakan `user_id` akun yang sedang login (menjaga struktur tetap *future-proof* jika suatu saat ada karyawan kasir tambahan).

## Diagram ERD

![Diagram ERD Database](assets/erd-database.png)

```mermaid
erDiagram
    users {
        int id PK
        varchar nama
        varchar username UK
        varchar password_hash
        enum role
        varchar pin_hash
        boolean is_active
    }

    categories {
        int id PK
        varchar nama UK
    }

    products {
        int id PK
        int category_id FK
        varchar nama
        varchar merek
        varchar lokasi_rak
        varchar satuan_dasar
        decimal stok_saat_ini
        decimal stok_minimum
        decimal harga_eceran
        decimal harga_reseller
        decimal min_qty_reseller
        varchar foto_url
        boolean is_active
    }

    product_units {
        int id PK
        int product_id FK
        varchar nama_satuan
        decimal nilai_konversi
        decimal harga_eceran_satuan
        decimal harga_reseller_satuan
    }

    price_histories {
        int id PK
        int product_id FK
        int user_id FK
        enum tipe_harga
        decimal harga_lama
        decimal harga_baru
        datetime created_at
    }

    customers {
        int id PK
        varchar nama
        varchar no_hp
        text alamat
        enum tipe_pelanggan
    }

    transactions {
        int id PK
        varchar no_nota UK
        datetime tanggal_transaksi
        int user_id FK
        int customer_id FK
        enum tipe_pembeli
        enum metode_bayar
        decimal subtotal
        decimal diskon
        decimal total_akhir
        decimal uang_diterima
        decimal kembalian
        enum status
        datetime jatuh_tempo
        decimal sisa_tagihan
        varchar bukti_bayar_url
        text void_reason
        int void_approved_by FK
    }

    transaction_items {
        int id PK
        int transaction_id FK
        int product_id FK
        varchar nama_satuan
        decimal qty
        decimal harga_saat_transaksi
        decimal subtotal
    }

    debt_payments {
        int id PK
        int transaction_id FK
        int user_id FK
        datetime tanggal_bayar
        decimal jumlah_bayar
        enum metode_bayar
        varchar bukti_bayar_url
    }

    deliveries {
        int id PK
        int transaction_id FK, UK
        text alamat_kirim
        varchar no_hp_penerima
        varchar nama_kurir
        enum status
        varchar surat_jalan_url
    }

    suppliers {
        int id PK
        varchar nama
        varchar no_hp
        text alamat
    }

    purchase_orders {
        int id PK
        int supplier_id FK
        int user_id FK
        varchar no_po UK
        datetime tanggal_pesan
        enum status
        varchar nota_kulakan_url
    }

    purchase_order_items {
        int id PK
        int purchase_order_id FK
        int product_id FK
        varchar nama_satuan
        decimal qty_dipesan
        decimal qty_diterima
    }

    stock_movements {
        int id PK
        int product_id FK
        int user_id FK
        enum tipe
        decimal qty_perubahan
        text catatan
        datetime created_at
    }

    returns {
        int id PK
        enum tipe_retur
        int transaction_id FK
        int supplier_id FK
        int product_id FK
        decimal qty
        text alasan
        decimal penyesuaian_uang
        int approved_by FK
    }

    stock_opnames {
        int id PK
        int product_id FK
        int user_id FK
        int approved_by FK
        decimal stok_sistem
        decimal stok_fisik
        decimal selisih
        text catatan
    }

    cashier_shifts {
        int id PK
        int user_id FK
        datetime waktu_buka
        datetime waktu_tutup
        decimal modal_awal
        decimal total_penjualan_tunai
        decimal total_pengeluaran_laci
        decimal uang_fisik_laci
        decimal selisih
        text catatan_selisih
        enum status
    }

    cash_expenses {
        int id PK
        int shift_id FK
        int user_id FK
        varchar keterangan
        decimal nominal
        datetime created_at
    }

    audit_logs {
        int id PK
        int user_id FK
        varchar aksi
        text detail
        datetime created_at
    }

    categories ||--o{ products : "memiliki"
    products ||--o{ product_units : "punya_konversi"
    products ||--o{ price_histories : "riwayat_harga"
    users ||--o{ price_histories : "mengubah"

    users ||--o{ transactions : "memproses"
    customers ||--o{ transactions : "melakukan"
    transactions ||--o{ transaction_items : "berisi"
    products ||--o{ transaction_items : "terjual_di"
    transactions ||--o{ debt_payments : "dicicil_via"
    users ||--o{ debt_payments : "mencatat"
    transactions ||--o| deliveries : "dikirim_via"

    suppliers ||--o{ purchase_orders : "memasok"
    users ||--o{ purchase_orders : "membuat"
    purchase_orders ||--o{ purchase_order_items : "berisi"
    products ||--o{ purchase_order_items : "dipesan_di"

    products ||--o{ stock_movements : "mutasi"
    users ||--o{ stock_movements : "mencatat"
    transactions ||--o{ returns : "retur_pelanggan"
    suppliers ||--o{ returns : "retur_pemasok"
    products ||--o{ returns : "diretur"
    users ||--o{ returns : "memproses"

    products ||--o{ stock_opnames : "diopname"
    users ||--o{ stock_opnames : "melakukan"

    users ||--o{ cashier_shifts : "membuka_shift"
    cashier_shifts ||--o{ cash_expenses : "punya_pengeluaran"
    users ||--o{ cash_expenses : "mencatat"
    users ||--o{ audit_logs : "jejak_aktivitas"
```

## Ringkasan Struktur 19 Tabel MySQL

### 1. Kelompok Pengguna
| Nama Tabel | Foreign Key (FK) | Peran dalam Sistem (1 Aktor) |
| :--- | :--- | :--- |
| `users` | — | Akun login Pemilik/Kasir (akses penuh) |

### 2. Kelompok Produk
| Nama Tabel | Foreign Key (FK) | Peran dalam Sistem (1 Aktor) |
| :--- | :--- | :--- |
| `categories` | — | Kategori material bangunan |
| `products` | `category_id` | Master barang, foto opsional (`foto_url`), stok desimal, dual harga (tanpa harga modal) |
| `product_units` | `product_id` | Konversi satuan curah/takaran (misal 1 dus = 20 kg) |
| `price_histories` | `product_id`, `user_id` | Riwayat perubahan harga jual eceran & reseller |

### 3. Kelompok Transaksi
| Nama Tabel | Foreign Key (FK) | Peran dalam Sistem (1 Aktor) |
| :--- | :--- | :--- |
| `customers` | — | Data pelanggan langganan (Reseller / Bon Tempo) |
| `transactions` | `user_id`, `customer_id`, `void_approved_by` | Header nota POS, metode bayar, status tempo & pembatalan |
| `transaction_items` | `transaction_id`, `product_id` | Item terjual dengan harga terkunci saat transaksi |
| `debt_payments` | `transaction_id`, `user_id` | Riwayat cicilan & pelunasan nota tempo |
| `deliveries` | `transaction_id` | Data pengiriman kurir toko & surat jalan |

### 4. Kelompok Inventori
| Nama Tabel | Foreign Key (FK) | Peran dalam Sistem (1 Aktor) |
| :--- | :--- | :--- |
| `suppliers` | — | Data pemasok / distributor |
| `purchase_orders` | `supplier_id`, `user_id` | Header pemesanan/kulakan barang ke pemasok |
| `purchase_order_items` | `purchase_order_id`, `product_id` | Rincian jumlah barang dipesan vs diterima |
| `stock_movements` | `product_id`, `user_id` | Kartu stok otomatis (setiap stok masuk/keluar) |
| `returns` | `transaction_id`, `supplier_id`, `product_id`, `approved_by` | Retur barang dari pelanggan maupun ke pemasok |
| `stock_opnames` | `product_id`, `user_id`, `approved_by` | Penyesuaian selisih stok fisik & sistem |

### 5. Kelompok Shift & Audit
| Nama Tabel | Foreign Key (FK) | Peran dalam Sistem (1 Aktor) |
| :--- | :--- | :--- |
| `cashier_shifts` | `user_id` | Modal awal, penjualan tunai, uang fisik & selisih tutup kasir |
| `cash_expenses` | `shift_id`, `user_id` | Pengeluaran operasional kecil dari laci kasir |
| `audit_logs` | `user_id` | Log aktivitas penting (void, retur, opname) |
