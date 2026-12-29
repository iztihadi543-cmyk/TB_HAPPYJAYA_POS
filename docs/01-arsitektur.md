# 01. Arsitektur Aplikasi — POS Toko Bangunan Happy Jaya

Aplikasi dirancang dengan pendekatan **Local-First Desktop Architecture**. Seluruh komponen (antarmuka desktop, server API, database MySQL, penyimpanan file bukti, dan printer thermal) berjalan secara lokal (*offline*) di satu PC kasir tanpa ketergantungan internet.

## Diagram Arsitektur

![Diagram Arsitektur Aplikasi](assets/arsitektur-aplikasi.png)

```mermaid
flowchart TB
    subgraph PC["PC Kasir Toko Bangunan Happy Jaya (100% Lokal / Offline)"]
        direction TB

        subgraph Electron["Aplikasi Desktop (Electron)"]
            direction LR
            Renderer["Renderer Process\n(React + TypeScript + Zustand)\nUI Kasir, Produk, Stok, Laporan"]
            Main["Main Process\n(Node.js / Electron API)\nAkses Sistem & Hardware"]
            Renderer <-->|"IPC (Inter-Process\nCommunication)"| Main
        end

        subgraph Backend["Local Backend Server (Node.js + Express)"]
            direction TB
            API["REST API & Middleware\n(Auth JWT Login)"]
            Validation["Validasi Input\n(Zod)"]
            ORM["Prisma ORM v6\n(Query & Migration)"]
            API --> Validation --> ORM
        end

        subgraph Storage["Penyimpanan Lokal"]
            direction LR
            DB[("MySQL 8\nhappy_jaya_pos")]
            FS["Folder Lokal (/uploads)\nFoto Produk, Bukti Transfer,\nNota PO, Surat Jalan"]
        end

        Renderer <-->|"HTTP / JSON\n(http://localhost:5000/api)"| API
        ORM <-->|"TCP / SQL\n(localhost:3306)"| DB
        API <-->|"Read / Write File"| FS
    end

    Printer["Printer Thermal / Nota\n(ESC/POS via USB)"]
    Main -->|"Print Command\n(Raw ESC/POS / OS Spooler)"| Printer
```

## Penjelasan Alur Koneksi Antar-Komponen

1. **Electron Renderer (React + TypeScript + Zustand) <-> Local Backend (Express API)**
   - Komunikasi data transaksi, produk, stok, pelanggan, pemasok, dan laporan dilakukan melalui HTTP REST API di `http://localhost:5000/api` dengan autentikasi JWT.
   - Zustand mengelola *state* lokal seperti keranjang kasir aktif, shift kasir berjalan, dan sesi login.
2. **Electron Renderer <-> Electron Main Process <-> Printer Thermal (USB)**
   - Saat kasir menekan tombol **Bayar & Cetak**, Renderer mengirim payload nota melalui **Electron IPC** ke Main Process.
   - Main Process meneruskan perintah cetak (*Raw ESC/POS* atau OS Spooler) langsung ke Printer Thermal tanpa menampilkan dialog print browser.
3. **Express (Zod & Prisma v6) <-> MySQL 8 (`happy_jaya_pos`)**
   - Setiap request masuk divalidasi oleh **Zod** (termasuk format angka desimal, harga, dan enum).
   - **Prisma ORM v6** mengeksekusi query ke database MySQL lokal pada port `3306`.
4. **Express <-> Penyimpanan File Lokal (`/uploads`)**
   - File gambar (foto produk di `/uploads/products/`, bukti transfer/QRIS, nota kulakan PO, surat jalan) disimpan di disk lokal dan diekspos sebagai static file (`http://localhost:5000/uploads/...`).
   - Database MySQL hanya menyimpan path/URL file agar ukuran database tetap ringan.
