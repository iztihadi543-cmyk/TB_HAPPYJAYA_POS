# 03. Alur Proses Sistem (UML & Flowchart — Versi 1 Aktor)

Seluruh alur bisnis di bawah ini dirancang untuk **1 Aktor Utama (Pemilik / Kasir)** dengan akses penuh, tanpa pop-up PIN Admin.

---

## 1. Use Case Diagram

![Use Case Diagram](assets/use-case.png)

```mermaid
flowchart LR
    User(["Pemilik / Kasir"])

    subgraph Sistem["Sistem POS Happy Jaya (Full Access)"]
        UC1("Login & Buka Shift Kasir")
        UC2("Transaksi POS, Pengurangan Stok & Cetak Nota")
        UC3("Terima Cicilan Bon / Tempo & Pengiriman")
        UC4("Void Transaksi & Retur Barang (Dialog Konfirmasi)")
        UC5("Kelola Master Produk, Dual Harga & Satuan")
        UC6("Kelola PO Pemasok & Penerimaan Barang")
        UC7("Stock Opname & Penyesuaian Stok")
        UC8("Catat Pengeluaran Laci & Tutup Kasir")
        UC9("Lihat Laporan Penjualan & Audit Log")
    end

    User --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6
    User --> UC7
    User --> UC8
    User --> UC9
```

---

## 2. Flowchart Transaksi Penjualan (POS), Pengurangan Stok & Cetak Nota

![Flowchart Transaksi POS](assets/flowchart-pos.png)

```mermaid
flowchart TD
    Start([Mulai Transaksi]) --> ShiftCheck{"Shift Kasir\nsudah dibuka?"}
    ShiftCheck -- Tidak --> BukaShift[Input Modal Awal Laci] --> PilihTipe
    ShiftCheck -- Ya --> PilihTipe["Pilih Tipe Pembeli\n(Eceran / Reseller)"]

    PilihTipe --> CariBarang["Cari Produk & Pilih Satuan\n(Dasar / Konversi)"]
    CariBarang --> InputQty["Input Qty (mendukung desimal)\n& Tambah ke Keranjang"]
    InputQty --> TambahLagi{"Tambah barang\nlain?"}
    TambahLagi -- Ya --> CariBarang
    TambahLagi -- Tidak --> Metode["Pilih Metode Bayar\n(Tunai / Transfer / QRIS / Tempo)"]

    Metode --> CekTempo{"Metode =\nTEMPO?"}
    CekTempo -- Ya --> PilihCust["Wajib Pilih Pelanggan\n& Tanggal Jatuh Tempo"] --> SimpanDB
    CekTempo -- Tidak --> CekTunai{"Metode =\nTUNAI?"}
    CekTunai -- Ya --> HitungKembali["Input Uang Diterima\n& Hitung Kembalian"] --> SimpanDB
    CekTunai -- Tidak --> UploadBukti["Upload Foto Bukti\nTransfer/QRIS (Opsional)"] --> SimpanDB

    SimpanDB["Backend (Prisma Transaction):\n1. Simpan transactions & transaction_items\n2. Konversi Qty ke Satuan Dasar\n3. Kurangi stok_saat_ini di products\n4. Catat log di stock_movements"]
    SimpanDB --> CekKirim{"Perlu diantar\nkurir toko?"}
    CekKirim -- Ya --> BuatKirim[Buat data di deliveries] --> Cetak
    CekKirim -- Tidak --> Cetak

    Cetak["Kirim data nota via Electron IPC\nke Printer Thermal (ESC/POS)"] --> End([Transaksi Selesai])
```

---

## 3. Sequence Diagram: Pembatalan (Void) Transaksi (Tanpa PIN)

```mermaid
sequenceDiagram
    actor User as Pemilik / Kasir
    participant UI as Electron (React UI)
    participant API as Express Backend
    participant DB as MySQL (Prisma)

    User->>UI: Klik "Void / Batalkan Nota"
    UI->>User: Tampilkan Dialog Konfirmasi & Form Alasan
    User->>UI: Isi alasan pembatalan & klik "Konfirmasi Void"
    UI->>API: POST /api/transactions/:id/void (alasan, JWT Token)
    API->>API: Validasi JWT & ambil user_id yang sedang login
    API->>DB: Update status transaksi = BATAL, void_reason, void_approved_by = user_id
    API->>DB: Kembalikan stok_saat_ini & catat stock_movements (VOID)
    API->>DB: Catat aktivitas ke audit_logs
    API-->>UI: 200 OK (Transaksi berhasil dibatalkan)
    UI-->>User: Status nota berubah BATAL & stok otomatis kembali
```

---

## 4. Flowchart Pembelian/Kulakan (PO)

```mermaid
flowchart LR
    A([Buat PO ke Pemasok]) --> B[Status: MENUNGGU]
    B --> C[Barang Datang & Cek Fisik]
    C --> D["Input Qty Diterima\n& Upload Foto Nota Kulakan"]
    D --> E["Konversi ke Satuan Dasar\n(misal: 1 dus -> +20 kg)"]
    E --> F["Tambah stok_saat_ini\n& Catat stock_movements"]
    F --> G{"Semua item\nsudah diterima?"}
    G -- Sebagian --> H[Status: SEBAGIAN_DITERIMA]
    G -- Lengkap --> I([Status: SELESAI])
```

---

## 5. Flowchart Tutup Kasir (Closing Shift)

```mermaid
flowchart LR
    S1([Klik Tutup Kasir]) --> S2["Sistem Hitung Target Laci:\nModal Awal + Penjualan Tunai\n- Pengeluaran Kecil Laci"]
    S2 --> S3[Hitung & Input\nUang Fisik di Laci]
    S3 --> S4{"Ada Selisih?\n(Fisik != Target)"}
    S4 -- Ya --> S5[Isi Catatan Selisih] --> S6
    S4 -- Tidak --> S6["Simpan ke cashier_shifts\n(Status: TUTUP)"]
    S6 --> S7([Cetak Rekap Shift & Selesai])
```

---

## 6. Flowchart Retur Barang (Pelanggan & Pemasok)

```mermaid
flowchart TD
    Start([Mulai Retur Barang]) --> PilihTipe{"Pilih Tipe Retur"}

    PilihTipe -- "Retur Pelanggan" --> CariNota["Cari No. Nota Transaksi\n& Pilih Barang yang Diretur"]
    CariNota --> InputPel["Input Qty Retur (desimal),\nAlasan & Penyesuaian Uang (opsional)"]
    InputPel --> KonfPel["Dialog Konfirmasi Retur"]
    KonfPel --> SimpanPel["Simpan ke returns (PELANGGAN)\n+ Tambah stok_saat_ini\n+ Catat stock_movements (RETUR_PELANGGAN)\n+ Catat audit_logs"]
    SimpanPel --> End([Retur Selesai])

    PilihTipe -- "Retur ke Pemasok" --> PilihSup["Pilih Pemasok\n& Pilih Barang yang Diretur"]
    PilihSup --> InputSup["Input Qty Retur (desimal)\n& Alasan Kerusakan/Cacat"]
    InputSup --> KonfSup["Dialog Konfirmasi Retur"]
    KonfSup --> SimpanSup["Simpan ke returns (PEMASOK)\n- Kurangi stok_saat_ini\n+ Catat stock_movements (RETUR_PEMASOK)\n+ Catat audit_logs"]
    SimpanSup --> End
```

---

## 7. Flowchart Pembayaran Cicilan Bon / Tempo

```mermaid
flowchart TD
    Start([Mulai Bayar Cicilan]) --> CariPiutang["Cari Pelanggan / Nota\nberstatus TEMPO"]
    CariPiutang --> TampilSisa["Tampilkan Total Tagihan\n& Sisa Tagihan Saat Ini"]
    TampilSisa --> InputBayar["Input Jumlah Bayar\n& Pilih Metode (Tunai / Transfer / QRIS)"]
    InputBayar --> CekValid{"Jumlah Bayar\n<= Sisa Tagihan?"}
    CekValid -- Tidak --> Err[Tampilkan Peringatan Nominal Berlebih] --> InputBayar
    CekValid -- Ya --> CekMetode{"Metode =\nTransfer / QRIS?"}
    CekMetode -- Ya --> Upload["Upload Foto Bukti Bayar (Opsional)"] --> ProsesDB
    CekMetode -- Tidak --> ProsesDB

    ProsesDB["Backend (Prisma Transaction):\n1. Simpan ke debt_payments\n2. Kurangi sisa_tagihan di transactions"]
    ProsesDB --> CekLunas{"sisa_tagihan\n== 0?"}
    CekLunas -- Ya --> SetLunas["Update status transaksi = LUNAS"] --> Cetak
    CekLunas -- Tidak --> TetapTempo["Status tetap TEMPO"] --> Cetak

    Cetak["Cetak Bukti Pembayaran Cicilan\nvia Printer Thermal (Opsional)"] --> End([Pembayaran Selesai])
```
