const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// PRNG deterministik agar hasil seeding konsisten & mudah diverifikasi
function createRng(seed = 20261230) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function round3(n) {
  return Number(Number(n).toFixed(3));
}

function round2(n) {
  return Number(Number(n).toFixed(2));
}

function toDec(n, digits = 3) {
  return Number(n).toFixed(digits);
}

function fmtDatePart(date) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function dateAt(baseNow, daysAgo, hour, minute) {
  const dt = new Date(
    baseNow.getFullYear(),
    baseNow.getMonth(),
    baseNow.getDate() - daysAgo,
    hour,
    minute,
    0,
    0
  );
  if (daysAgo === 0 && dt.getTime() > baseNow.getTime() - 60000) {
    return new Date(Math.max(
      new Date(baseNow.getFullYear(), baseNow.getMonth(), baseNow.getDate(), 7, 45, 0, 0).getTime(),
      baseNow.getTime() - (5 + Math.floor(Math.random() * 10)) * 60000
    ));
  }
  return dt;
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function fmtRupiah(val) {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

async function main() {
  const rng = createRng(20261230);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 30, 0, 0);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));

  console.log('Memulai seeding simulasi 3 bulan POS TB Happy Jaya...');

  // ==============================================================
  // 1. PEMBERSIHAN DATA LAMA (Pertahankan akun admin)
  // ==============================================================
  await prisma.$transaction(async (tx) => {
    await tx.debtPayment.deleteMany();
    await tx.delivery.deleteMany();
    await tx.productReturn.deleteMany();
    await tx.transactionItem.deleteMany();
    await tx.transaction.deleteMany();
    await tx.purchaseOrderItem.deleteMany();
    await tx.purchaseOrder.deleteMany();
    await tx.stockMovement.deleteMany();
    await tx.stockOpname.deleteMany();
    await tx.cashExpense.deleteMany();
    await tx.cashierShift.deleteMany();
    await tx.auditLog.deleteMany();
    await tx.priceHistory.deleteMany();
    await tx.productUnit.deleteMany();
    await tx.product.deleteMany();
    await tx.category.deleteMany();
    await tx.customer.deleteMany();
    await tx.supplier.deleteMany();
  });

  let admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!admin) {
    const passwordHash = await bcrypt.hash('admin123', 10);
    admin = await prisma.user.create({
      data: {
        nama: 'Pemilik Happy Jaya',
        username: 'admin',
        passwordHash,
        role: 'ADMIN',
        isActive: true,
      },
    });
  }

  // ==============================================================
  // 2. MASTER DATA TOKO BANGUNAN (TANPA "Bahan Pokok", TANPA lokasi_rak)
  // ==============================================================
  const categoryNames = [
    'Semen & Mortar',
    'Besi & Baja',
    'Cat & Pelapis',
    'Paku & Baut',
    'Pipa & Sanitasi',
    'Kabel & Listrik',
    'Alat Pertukangan',
  ];

  const categories = {};
  for (const nama of categoryNames) {
    const cat = await prisma.category.create({ data: { nama } });
    categories[nama] = cat;
  }

  const productDefs = [
    {
      key: 'semen_tr',
      cat: 'Semen & Mortar',
      nama: 'Semen Tiga Roda 50kg',
      merek: 'Tiga Roda',
      satuanDasar: 'sak',
      stokMinimum: 20,
      hargaEceran: 68000,
      hargaReseller: 65000,
      minQtyReseller: 10,
      units: [{ namaSatuan: 'palet', nilaiKonversi: 40, hargaEceranSatuan: 2680000, hargaResellerSatuan: 2560000 }],
    },
    {
      key: 'semen_gresik',
      cat: 'Semen & Mortar',
      nama: 'Semen Gresik 40kg',
      merek: 'Semen Gresik',
      satuanDasar: 'sak',
      stokMinimum: 15,
      hargaEceran: 56000,
      hargaReseller: 53500,
      minQtyReseller: 10,
      units: [],
    },
    {
      key: 'mortar_mu',
      cat: 'Semen & Mortar',
      nama: 'Mortar Perekat Bata Ringan 40kg',
      merek: 'MU',
      satuanDasar: 'sak',
      stokMinimum: 12,
      hargaEceran: 105000,
      hargaReseller: 100000,
      minQtyReseller: 5,
      targetStatus: 'LOW', // Disisakan hampir habis
      targetFinalQty: 8,
      units: [],
    },
    {
      key: 'besi_10',
      cat: 'Besi & Baja',
      nama: 'Besi Beton Polos 10mm (12m)',
      merek: 'KS',
      satuanDasar: 'batang',
      stokMinimum: 25,
      hargaEceran: 74000,
      hargaReseller: 71000,
      minQtyReseller: 20,
      units: [{ namaSatuan: 'ikat', nilaiKonversi: 10, hargaEceranSatuan: 730000, hargaResellerSatuan: 700000 }],
    },
    {
      key: 'besi_8',
      cat: 'Besi & Baja',
      nama: 'Besi Beton Polos 8mm (12m)',
      merek: 'KS',
      satuanDasar: 'batang',
      stokMinimum: 30,
      hargaEceran: 52000,
      hargaReseller: 49500,
      minQtyReseller: 20,
      units: [],
    },
    {
      key: 'holo_4x4',
      cat: 'Besi & Baja',
      nama: 'Besi Hollow Galvanis 4x4 (6m)',
      merek: 'SPB',
      satuanDasar: 'batang',
      stokMinimum: 15,
      hargaEceran: 98000,
      hargaReseller: 93000,
      minQtyReseller: 10,
      units: [],
    },
    {
      key: 'cat_dulux',
      cat: 'Cat & Pelapis',
      nama: 'Cat Tembok Dulux Catylac Putih 5kg',
      merek: 'Dulux',
      satuanDasar: 'galon',
      stokMinimum: 8,
      hargaEceran: 148000,
      hargaReseller: 140000,
      minQtyReseller: 4,
      units: [{ namaSatuan: 'dus', nilaiKonversi: 4, hargaEceranSatuan: 580000, hargaResellerSatuan: 552000 }],
    },
    {
      key: 'cat_nodrop',
      cat: 'Cat & Pelapis',
      nama: 'Cat Pelapis Anti Bocor No Drop 4kg',
      merek: 'Avian',
      satuanDasar: 'galon',
      stokMinimum: 6,
      hargaEceran: 215000,
      hargaReseller: 205000,
      minQtyReseller: 3,
      targetStatus: 'LOW', // Disisakan hampir habis
      targetFinalQty: 4,
      units: [],
    },
    {
      key: 'cat_kayu',
      cat: 'Cat & Pelapis',
      nama: 'Cat Kayu & Besi Avian Hitam 1kg',
      merek: 'Avian',
      satuanDasar: 'kaleng',
      stokMinimum: 10,
      hargaEceran: 68000,
      hargaReseller: 64000,
      minQtyReseller: 6,
      units: [],
    },
    {
      key: 'paku_beton',
      cat: 'Paku & Baut',
      nama: 'Paku Beton 5cm',
      merek: 'Marabu',
      satuanDasar: 'kg',
      stokMinimum: 10,
      hargaEceran: 32000,
      hargaReseller: 29000,
      minQtyReseller: 5,
      curah: true,
      targetStatus: 'LOW', // Disisakan hampir habis (desimal!)
      targetFinalQty: 6.5,
      units: [{ namaSatuan: 'dus', nilaiKonversi: 20, hargaEceranSatuan: 610000, hargaResellerSatuan: 560000 }],
    },
    {
      key: 'paku_kayu',
      cat: 'Paku & Baut',
      nama: 'Paku Kayu 7cm',
      merek: 'Lion',
      satuanDasar: 'kg',
      stokMinimum: 12,
      hargaEceran: 22000,
      hargaReseller: 20000,
      minQtyReseller: 5,
      curah: true,
      units: [],
    },
    {
      key: 'kawat_bendrat',
      cat: 'Paku & Baut',
      nama: 'Kawat Bendrat Ikat Besi',
      merek: 'Lokal',
      satuanDasar: 'kg',
      stokMinimum: 10,
      hargaEceran: 24000,
      hargaReseller: 22000,
      minQtyReseller: 5,
      curah: true,
      units: [{ namaSatuan: 'roll', nilaiKonversi: 25, hargaEceranSatuan: 575000, hargaResellerSatuan: 535000 }],
    },
    {
      key: 'pipa_34',
      cat: 'Pipa & Sanitasi',
      nama: 'Pipa PVC Rucika AW 3/4 inch (4m)',
      merek: 'Rucika',
      satuanDasar: 'batang',
      stokMinimum: 15,
      hargaEceran: 42000,
      hargaReseller: 39000,
      minQtyReseller: 10,
      units: [],
    },
    {
      key: 'lem_pipa',
      cat: 'Pipa & Sanitasi',
      nama: 'Lem Pipa PVC Isarplas 400g',
      merek: 'Isarplas',
      satuanDasar: 'kaleng',
      stokMinimum: 6,
      hargaEceran: 52000,
      hargaReseller: 48000,
      minQtyReseller: 6,
      targetStatus: 'OUT', // Disisakan HABIS (0)
      targetFinalQty: 0,
      units: [],
    },
    {
      key: 'kran_onda',
      cat: 'Pipa & Sanitasi',
      nama: 'Kran Air Tembok Onda 1/2 inch',
      merek: 'Onda',
      satuanDasar: 'buah',
      stokMinimum: 10,
      hargaEceran: 38000,
      hargaReseller: 34500,
      minQtyReseller: 6,
      units: [],
    },
    {
      key: 'kabel_nym',
      cat: 'Kabel & Listrik',
      nama: 'Kabel NYM Eterna 2x1.5mm',
      merek: 'Eterna',
      satuanDasar: 'meter',
      stokMinimum: 40,
      hargaEceran: 14500,
      hargaReseller: 13200,
      minQtyReseller: 25,
      curah: true,
      units: [{ namaSatuan: 'roll', nilaiKonversi: 50, hargaEceranSatuan: 695000, hargaResellerSatuan: 645000 }],
    },
    {
      key: 'saklar_broco',
      cat: 'Kabel & Listrik',
      nama: 'Saklar Seri Inbow Broco',
      merek: 'Broco',
      satuanDasar: 'buah',
      stokMinimum: 12,
      hargaEceran: 28000,
      hargaReseller: 25500,
      minQtyReseller: 10,
      units: [],
    },
    {
      key: 'sekop_pasir',
      cat: 'Alat Pertukangan',
      nama: 'Sekop Pasir Gagang Kayu',
      merek: 'Buaya',
      satuanDasar: 'buah',
      stokMinimum: 6,
      hargaEceran: 78000,
      hargaReseller: 72000,
      minQtyReseller: 4,
      units: [],
    },
  ];

  const productsByKey = {};
  const stockMap = new Map();

  for (const def of productDefs) {
    const created = await prisma.product.create({
      data: {
        categoryId: categories[def.cat].id,
        nama: def.nama,
        merek: def.merek,
        lokasiRak: null, // Wajib null
        satuanDasar: def.satuanDasar,
        stokSaatIni: '0.000',
        stokMinimum: toDec(def.stokMinimum, 3),
        hargaEceran: toDec(def.hargaEceran, 2),
        hargaReseller: toDec(def.hargaReseller, 2),
        minQtyReseller: def.minQtyReseller ? toDec(def.minQtyReseller, 3) : null,
        foto_url: null,
        isActive: true,
        ...(def.units.length > 0
          ? {
              units: {
                create: def.units.map((u) => ({
                  namaSatuan: u.namaSatuan,
                  nilaiKonversi: toDec(u.nilaiKonversi, 3),
                  hargaEceranSatuan: toDec(u.hargaEceranSatuan, 2),
                  hargaResellerSatuan: toDec(u.hargaResellerSatuan, 2),
                })),
              },
            }
          : {}),
      },
      include: { units: true },
    });
    productsByKey[def.key] = { ...created, def };
    stockMap.set(created.id, 0);
  }

  // 5 Catatan riwayat perubahan harga (price_histories)
  const priceHistorySeed = [
    { key: 'semen_tr', daysAgo: 72, tipe: 'ECERAN', lama: 66000, baru: 68000 },
    { key: 'semen_tr', daysAgo: 72, tipe: 'RESELLER', lama: 63500, baru: 65000 },
    { key: 'besi_10', daysAgo: 48, tipe: 'ECERAN', lama: 72000, baru: 74000 },
    { key: 'cat_dulux', daysAgo: 31, tipe: 'ECERAN', lama: 142000, baru: 148000 },
    { key: 'kabel_nym', daysAgo: 15, tipe: 'RESELLER', lama: 12800, baru: 13200 },
  ];
  for (const ph of priceHistorySeed) {
    await prisma.priceHistory.create({
      data: {
        productId: productsByKey[ph.key].id,
        userId: admin.id,
        tipeHarga: ph.tipe,
        hargaLama: toDec(ph.lama, 2),
        hargaBaru: toDec(ph.baru, 2),
        createdAt: dateAt(now, ph.daysAgo, 9, 15),
      },
    });
  }

  // 8 Pelanggan (4 BIASA/Eceran + 4 RESELLER/Pemborong)
  const customerDefs = [
    { nama: 'Pak Budi Santoso', noHp: '081234567801', alamat: 'Jl. Melati No. 12, RT 02', tipe: 'BIASA' },
    { nama: 'Bu Siti Rahayu', noHp: '081234567802', alamat: 'Jl. Kenanga No. 5', tipe: 'BIASA' },
    { nama: 'Pak Agus Wijaya', noHp: '081234567803', alamat: 'Perum Asri Blok C4', tipe: 'BIASA' },
    { nama: 'Pak Slamet Riyadi', noHp: '081234567804', alamat: 'Kp. Dukuh RT 05/01', tipe: 'BIASA' },
    { nama: 'CV Maju Jaya Konstruksi', noHp: '081398765401', alamat: 'Jl. Raya Industri No. 88', tipe: 'RESELLER' },
    { nama: 'Mandor Eko Prasetyo', noHp: '081398765402', alamat: 'Proyek Ruko Pasar Baru', tipe: 'RESELLER' },
    { nama: 'PT Karya Mandiri Bangun', noHp: '081398765403', alamat: 'Jl. Ahmad Yani No. 21', tipe: 'RESELLER' },
    { nama: 'UD Sumber Rezeki', noHp: '081398765404', alamat: 'Jl. Pemuda No. 14', tipe: 'RESELLER' },
  ];
  const customers = [];
  for (const c of customerDefs) {
    customers.push(
      await prisma.customer.create({
        data: { nama: c.nama, noHp: c.noHp, alamat: c.alamat, tipePelanggan: c.tipe },
      })
    );
  }
  const resellerCustomers = customers.filter((c) => c.tipePelanggan === 'RESELLER');
  const biasaCustomers = customers.filter((c) => c.tipePelanggan === 'BIASA');

  // 4 Pemasok Material Bangunan
  const supplierDefs = [
    { nama: 'PT Indocement Distributor', noHp: '0215551001', alamat: 'Kawasan Industri Cikarang' },
    { nama: 'CV Baja Nusantara', noHp: '0215551002', alamat: 'Jl. Pahlawan Seribu No. 45' },
    { nama: 'PT Avia Avian Cabang Barat', noHp: '0215551003', alamat: 'Jl. Daan Mogot Km 14' },
    { nama: 'UD Elektro & Pipa Sentosa', noHp: '0215551004', alamat: 'Jl. Hayam Wuruk No. 92' },
  ];
  const suppliers = [];
  for (const s of supplierDefs) {
    suppliers.push(await prisma.supplier.create({ data: s }));
  }

  // Helper catat perubahan stok & update stockMap
  async function applyStockMovement({ productId, tipe, qtyPerubahan, catatan, createdAt }) {
    const prev = stockMap.get(productId) || 0;
    const next = round3(prev + qtyPerubahan);
    if (next < -0.0001) {
      throw new Error(`Stok negatif terdeteksi untuk productId=${productId}: ${prev} + ${qtyPerubahan} = ${next}`);
    }
    stockMap.set(productId, Math.max(0, next));
    await prisma.stockMovement.create({
      data: {
        productId,
        userId: admin.id,
        tipe,
        qtyPerubahan: toDec(round3(qtyPerubahan), 3),
        catatan,
        createdAt,
      },
    });
  }

  // Counter nomor urut harian
  const notaSeqByDay = {};
  const poSeqByDay = {};
  function nextNota(dt) {
    const part = fmtDatePart(dt);
    notaSeqByDay[part] = (notaSeqByDay[part] || 0) + 1;
    return `NT-${part}-${String(notaSeqByDay[part]).padStart(3, '0')}`;
  }
  function nextPo(dt) {
    const part = fmtDatePart(dt);
    poSeqByDay[part] = (poSeqByDay[part] || 0) + 1;
    return `PO-${part}-${String(poSeqByDay[part]).padStart(3, '0')}`;
  }

  // ==============================================================
  // 3. KULAKAN PO (8 PO: 6 SELESAI, 1 SEBAGIAN_DITERIMA, 1 MENUNGGU)
  // ==============================================================
  const poPlans = [
    {
      daysAgo: 86,
      supplierIdx: 0,
      status: 'SELESAI',
      items: [
        { key: 'semen_tr', satuan: 'sak', dipesan: 160, diterima: 160 },
        { key: 'semen_gresik', satuan: 'sak', dipesan: 100, diterima: 100 },
        { key: 'mortar_mu', satuan: 'sak', dipesan: 45, diterima: 45 },
      ],
    },
    {
      daysAgo: 84,
      supplierIdx: 1,
      status: 'SELESAI',
      items: [
        { key: 'besi_10', satuan: 'batang', dipesan: 140, diterima: 140 },
        { key: 'besi_8', satuan: 'batang', dipesan: 160, diterima: 160 },
        { key: 'holo_4x4', satuan: 'batang', dipesan: 70, diterima: 70 },
        { key: 'paku_beton', satuan: 'kg', dipesan: 55, diterima: 55 },
        { key: 'paku_kayu', satuan: 'kg', dipesan: 65, diterima: 65 },
        { key: 'kawat_bendrat', satuan: 'kg', dipesan: 50, diterima: 50 },
      ],
    },
    {
      daysAgo: 78,
      supplierIdx: 2,
      status: 'SELESAI',
      items: [
        { key: 'cat_dulux', satuan: 'galon', dipesan: 45, diterima: 45 },
        { key: 'cat_nodrop', satuan: 'galon', dipesan: 28, diterima: 28 },
        { key: 'cat_kayu', satuan: 'kaleng', dipesan: 50, diterima: 50 },
        { key: 'sekop_pasir', satuan: 'buah', dipesan: 32, diterima: 32 },
      ],
    },
    {
      daysAgo: 75,
      supplierIdx: 3,
      status: 'SELESAI',
      items: [
        { key: 'pipa_34', satuan: 'batang', dipesan: 90, diterima: 90 },
        { key: 'lem_pipa', satuan: 'kaleng', dipesan: 26, diterima: 26 },
        { key: 'kran_onda', satuan: 'buah', dipesan: 55, diterima: 55 },
        { key: 'kabel_nym', satuan: 'meter', dipesan: 320, diterima: 320 },
        { key: 'saklar_broco', satuan: 'buah', dipesan: 65, diterima: 65 },
      ],
    },
    {
      daysAgo: 42,
      supplierIdx: 0,
      status: 'SELESAI',
      items: [
        { key: 'semen_tr', satuan: 'sak', dipesan: 120, diterima: 120 },
        { key: 'semen_gresik', satuan: 'sak', dipesan: 80, diterima: 80 },
        { key: 'kawat_bendrat', satuan: 'kg', dipesan: 25, diterima: 25 },
        { key: 'sekop_pasir', satuan: 'buah', dipesan: 25, diterima: 25 },
      ],
    },
    {
      daysAgo: 20,
      supplierIdx: 1,
      status: 'SELESAI',
      items: [
        { key: 'besi_10', satuan: 'batang', dipesan: 80, diterima: 80 },
        { key: 'besi_8', satuan: 'batang', dipesan: 90, diterima: 90 },
        { key: 'paku_kayu', satuan: 'kg', dipesan: 40, diterima: 40 },
        { key: 'kabel_nym', satuan: 'roll', dipesan: 4, diterima: 4 }, // konversi 4 * 50 = 200 m
      ],
    },
    {
      daysAgo: 4,
      supplierIdx: 2,
      status: 'SEBAGIAN_DITERIMA',
      items: [
        { key: 'cat_dulux', satuan: 'galon', dipesan: 24, diterima: 16 },
        { key: 'cat_kayu', satuan: 'kaleng', dipesan: 20, diterima: 10 },
      ],
    },
    {
      daysAgo: 1,
      supplierIdx: 3,
      status: 'MENUNGGU',
      items: [
        { key: 'lem_pipa', satuan: 'kaleng', dipesan: 24, diterima: 0 },
        { key: 'pipa_34', satuan: 'batang', dipesan: 40, diterima: 0 },
        { key: 'saklar_broco', satuan: 'buah', dipesan: 30, diterima: 0 },
      ],
    },
  ];

  for (const plan of poPlans) {
    const dt = dateAt(now, plan.daysAgo, 8, randInt(10, 45));
    const noPo = nextPo(dt);
    const po = await prisma.purchaseOrder.create({
      data: {
        supplierId: suppliers[plan.supplierIdx].id,
        userId: admin.id,
        noPo,
        tanggalPesan: dt,
        status: plan.status,
        createdAt: dt,
        items: {
          create: plan.items.map((it) => ({
            productId: productsByKey[it.key].id,
            namaSatuan: it.satuan,
            qtyDipesan: toDec(it.dipesan, 3),
            qtyDiterima: toDec(it.diterima, 3),
          })),
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        aksi: 'BUAT_PO',
        detail: `Membuat PO ${noPo} ke pemasok "${suppliers[plan.supplierIdx].nama}" (${plan.items.length} jenis barang)`,
        createdAt: dt,
      },
    });

    for (const it of plan.items) {
      if (it.diterima <= 0) continue;
      const prod = productsByKey[it.key];
      let mult = 1;
      if (it.satuan !== prod.satuanDasar) {
        const u = prod.units.find((un) => un.namaSatuan === it.satuan);
        if (u) mult = Number(u.nilaiKonversi);
      }
      const deltaBase = round3(it.diterima * mult);
      await applyStockMovement({
        productId: prod.id,
        tipe: 'MASUK_KULAKAN',
        qtyPerubahan: deltaBase,
        catatan: `Penerimaan ${po.noPo} (${it.diterima} ${it.satuan})`,
        createdAt: new Date(dt.getTime() + 45 * 60000),
      });
    }
  }

  // ==============================================================
  // 4. TRANSAKSI PENJUALAN (102 Nota tersebar 3 bulan, Kemarin & Hari Ini)
  // ==============================================================
  // Pilih hari-hari operasi: ~32 hari di Bulan-2, ~34 hari di Bulan-1, s.d. kemarin & hari ini
  const opDays = [];
  for (let d = 80; d >= 2; d -= 2) {
    opDays.push(d);
  }
  // Tambahkan beberapa hari ekstra di bulan berjalan agar padat
  for (const d of [17, 9, 5]) {
    if (!opDays.includes(d)) opDays.push(d);
  }
  opDays.push(1); // Wajib Kemarin
  opDays.push(0); // Wajib Hari Ini
  opDays.sort((a, b) => b - a);

  const createdTransactions = [];
  const allProductList = Object.values(productsByKey);
  const regularSellKeys = [
    'semen_tr',
    'semen_gresik',
    'besi_10',
    'besi_8',
    'holo_4x4',
    'cat_dulux',
    'cat_kayu',
    'paku_kayu',
    'kawat_bendrat',
    'pipa_34',
    'kran_onda',
    'kabel_nym',
    'saklar_broco',
    'sekop_pasir',
  ];

  // Kontrol khusus agar 3 barang LOW & 1 barang OUT tidak habis terlalu dini di tengah simulasi
  const reservedKeys = new Set(['mortar_mu', 'cat_nodrop', 'paku_beton', 'lem_pipa']);

  function getUnitPrice(prod, tipePembeli, unitName, qtyBaseTotal) {
    let useReseller = tipePembeli === 'RESELLER';
    if (useReseller && prod.minQtyReseller && qtyBaseTotal < Number(prod.minQtyReseller)) {
      useReseller = false;
    }
    if (unitName === prod.satuanDasar) {
      return useReseller ? Number(prod.hargaReseller) : Number(prod.hargaEceran);
    }
    const u = prod.units.find((un) => un.namaSatuan === unitName);
    if (!u) return useReseller ? Number(prod.hargaReseller) : Number(prod.hargaEceran);
    return useReseller
      ? Number(u.hargaResellerSatuan)
      : Number(u.hargaEceranSatuan);
  }

  let txCounter = 0;
  const tempoCreatedList = [];

  for (const daysAgo of opDays) {
    let txCountForDay = daysAgo === 0 ? 5 : daysAgo === 1 ? 6 : randInt(1, 3);
    // Pastikan total sekitar ~100-112 nota
    if (daysAgo > 1 && txCounter > 96) txCountForDay = 1;

    for (let i = 0; i < txCountForDay; i += 1) {
      txCounter += 1;
      const hour = daysAgo === 0 ? Math.min(8 + i, Math.max(8, now.getHours())) : randInt(8, 16);
      const minute = daysAgo === 0 ? randInt(5, 35) : randInt(5, 55);
      let txDate = dateAt(now, daysAgo, hour, minute);
      if (daysAgo === 0) {
        if (txDate.getTime() < todayStart.getTime() + 10 * 60000) {
          txDate = new Date(todayStart.getTime() + (10 + i * 12) * 60000);
        }
        if (txDate.getTime() > now.getTime() - 60000) {
          txDate = new Date(Math.max(todayStart.getTime() + 5 * 60000, now.getTime() - (2 + (5 - i) * 4) * 60000));
        }
      }

      const isReseller = rng() < 0.38;
      const tipePembeli = isReseller ? 'RESELLER' : 'ECERAN';
      const customer =
        isReseller
          ? pick(resellerCustomers)
          : rng() < 0.55
            ? pick(biasaCustomers)
            : null;

      // Metode bayar bervariasi
      let metodeBayar;
      if (daysAgo === 0 && i === 0) metodeBayar = 'TUNAI';
      else if (daysAgo === 0 && i === 1) metodeBayar = 'TRANSFER';
      else if (daysAgo === 0 && i === 2) metodeBayar = 'QRIS';
      else if (daysAgo === 0 && i === 3) metodeBayar = 'TUNAI';
      else if (daysAgo === 0 && i === 4) metodeBayar = 'TEMPO';
      else {
        const r = rng();
        if (r < 0.5) metodeBayar = 'TUNAI';
        else if (r < 0.72) metodeBayar = 'TRANSFER';
        else if (r < 0.86) metodeBayar = 'QRIS';
        else metodeBayar = 'TEMPO';
      }

      // Pastikan TEMPO punya pelanggan
      const txCustomer =
        metodeBayar === 'TEMPO' ? customer || pick(resellerCustomers) : customer;

      // Pilih 1-3 item dari stok yang tersedia
      const itemTarget = randInt(1, 3);
      const chosenKeys = new Set();
      const lines = [];

      let attempts = 0;
      while (lines.length < itemTarget && attempts < 20) {
        attempts += 1;
        const k = pick(regularSellKeys);
        if (chosenKeys.has(k)) continue;
        const prod = productsByKey[k];
        const available = stockMap.get(prod.id) || 0;
        if (available < 2) continue;

        let unitName = prod.satuanDasar;
        let mult = 1;
        let qty = 1;

        // Kadang gunakan satuan konversi (dus/roll/ikat)
        if (prod.units.length > 0 && isReseller && rng() < 0.25) {
          const u = prod.units[0];
          const uMult = Number(u.nilaiKonversi);
          if (available >= uMult) {
            unitName = u.namaSatuan;
            mult = uMult;
            qty = 1;
          }
        } else if (prod.def.curah && rng() < 0.5) {
          // Qty desimal realistis
          const decChoices = prod.satuanDasar === 'meter' ? [2.5, 5.5, 7.5, 10] : [0.5, 1.5, 2.5];
          const candidate = pick(decChoices);
          qty = Math.min(candidate, available);
        } else {
          const maxQty = isReseller ? Math.min(6, Math.floor(available)) : Math.min(3, Math.floor(available));
          if (maxQty < 1) continue;
          qty = randInt(1, maxQty);
        }

        const qtyBase = round3(qty * mult);
        if (qtyBase <= 0 || qtyBase > available) continue;

        const harga = getUnitPrice(prod, tipePembeli, unitName, qtyBase);
        const subtotalLine = round2(qty * harga);
        lines.push({
          productId: prod.id,
          namaBarang: prod.nama,
          satuanDasar: prod.satuanDasar,
          namaSatuan: unitName,
          qty: round3(qty),
          qtyBase,
          harga,
          subtotal: subtotalLine,
        });
        chosenKeys.add(k);
      }

      if (lines.length === 0) continue;

      const subtotal = round2(lines.reduce((acc, l) => acc + l.subtotal, 0));
      const diskon = rng() < 0.22 && subtotal >= 150000 ? pick([5000, 10000, 15000, 20000]) : 0;
      const totalAkhir = round2(subtotal - diskon);

      let uangDiterima = 0;
      let kembalian = 0;
      if (metodeBayar === 'TUNAI') {
        const roundStep = totalAkhir >= 100000 ? 50000 : 10000;
        uangDiterima = Math.ceil(totalAkhir / roundStep) * roundStep;
        if (uangDiterima === totalAkhir && rng() < 0.3) uangDiterima += roundStep;
        kembalian = round2(uangDiterima - totalAkhir);
      } else if (metodeBayar === 'TRANSFER' || metodeBayar === 'QRIS') {
        uangDiterima = totalAkhir;
        kembalian = 0;
      }

      const isTempo = metodeBayar === 'TEMPO';
      const dueDate = isTempo
        ? new Date(txDate.getFullYear(), txDate.getMonth(), txDate.getDate() + 14, 23, 59, 59, 999)
        : null;

      const noNota = nextNota(txDate);
      const txRow = await prisma.transaction.create({
        data: {
          noNota,
          tanggalTransaksi: txDate,
          userId: admin.id,
          customerId: txCustomer ? txCustomer.id : null,
          tipePembeli,
          metodeBayar,
          subtotal: toDec(subtotal, 2),
          diskon: toDec(diskon, 2),
          totalAkhir: toDec(totalAkhir, 2),
          uangDiterima: toDec(uangDiterima, 2),
          kembalian: toDec(kembalian, 2),
          status: isTempo ? 'TEMPO' : 'LUNAS',
          jatuhTempo: dueDate,
          sisaTagihan: isTempo ? toDec(totalAkhir, 2) : '0.00',
          createdAt: txDate,
          items: {
            create: lines.map((l) => ({
              productId: l.productId,
              namaSatuan: l.namaSatuan,
              qty: toDec(l.qty, 3),
              hargaSaatTransaksi: toDec(l.harga, 2),
              subtotal: toDec(l.subtotal, 2),
            })),
          },
        },
      });

      for (const l of lines) {
        await applyStockMovement({
          productId: l.productId,
          tipe: 'KELUAR_PENJUALAN',
          qtyPerubahan: -l.qtyBase,
          catatan: `Penjualan ${noNota} (${l.qty} ${l.namaSatuan})`,
          createdAt: txDate,
        });
      }

      createdTransactions.push({ ...txRow, lines, daysAgo });
      if (isTempo) tempoCreatedList.push({ ...txRow, daysAgo });
    }
  }

  // Penjualan khusus untuk memastikan 3 barang LOW & 1 barang OUT sesuai target
  const targetDepletions = [
    { key: 'mortar_mu', finalQty: 8, daysAgo: 28, customer: resellerCustomers[0] },
    { key: 'cat_nodrop', finalQty: 4, daysAgo: 18, customer: biasaCustomers[0] },
    { key: 'paku_beton', finalQty: 6.5, daysAgo: 10, customer: resellerCustomers[1] },
    { key: 'lem_pipa', finalQty: 0, daysAgo: 3, customer: resellerCustomers[2] },
  ];

  for (const td of targetDepletions) {
    const prod = productsByKey[td.key];
    const current = stockMap.get(prod.id) || 0;
    const needed = round3(current - td.finalQty);
    if (needed <= 0) continue;

    // Pecah menjadi 2 nota agar terlihat natural
    const qty1 = round3(Math.floor((needed * 0.55) * 2) / 2);
    const qty2 = round3(needed - qty1);
    const splits = [
      { qty: qty1, daysAgo: td.daysAgo + 16, metode: 'TUNAI' },
      { qty: qty2, daysAgo: td.daysAgo, metode: 'TRANSFER' },
    ].filter((s) => s.qty > 0);

    for (const sp of splits) {
      const dt = dateAt(now, sp.daysAgo, randInt(10, 15), randInt(10, 50));
      const noNota = nextNota(dt);
      const harga = Number(prod.hargaReseller);
      const total = round2(sp.qty * harga);
      const txRow = await prisma.transaction.create({
        data: {
          noNota,
          tanggalTransaksi: dt,
          userId: admin.id,
          customerId: td.customer.id,
          tipePembeli: 'RESELLER',
          metodeBayar: sp.metode,
          subtotal: toDec(total, 2),
          diskon: '0.00',
          totalAkhir: toDec(total, 2),
          uangDiterima: toDec(total, 2),
          kembalian: '0.00',
          status: 'LUNAS',
          sisaTagihan: '0.00',
          createdAt: dt,
          items: {
            create: [
              {
                productId: prod.id,
                namaSatuan: prod.satuanDasar,
                qty: toDec(sp.qty, 3),
                hargaSaatTransaksi: toDec(harga, 2),
                subtotal: toDec(total, 2),
              },
            ],
          },
        },
      });
      await applyStockMovement({
        productId: prod.id,
        tipe: 'KELUAR_PENJUALAN',
        qtyPerubahan: -sp.qty,
        catatan: `Penjualan ${noNota} (${sp.qty} ${prod.satuanDasar})`,
        createdAt: dt,
      });
      createdTransactions.push({ ...txRow, daysAgo: sp.daysAgo });
    }
  }

  // ==============================================================
  // 5. 4 NOTA VOID / DIBATALKAN
  // ==============================================================
  const voidReasons = [
    'Pelanggan membatalkan pembelian',
    'Salah input barang atau jumlah',
    'Salah pilih metode pembayaran',
    'Barang tidak jadi diambil tukang',
  ];
  const voidCandidates = createdTransactions.filter(
    (t) =>
      t.status === 'LUNAS' &&
      t.daysAgo >= 2 &&
      t.daysAgo <= 60 &&
      t.lines &&
      t.lines.every((l) => !reservedKeys.has(allProductList.find((p) => p.id === l.productId)?.def?.key))
  );
  const voidedIds = new Set();
  for (let i = 0; i < 4 && i < voidCandidates.length; i += 1) {
    const idx = Math.floor((i + 0.5) * (voidCandidates.length / 4));
    const cand = voidCandidates[idx];
    if (!cand || voidedIds.has(cand.id)) continue;
    voidedIds.add(cand.id);
    const reason = voidReasons[i];
    const voidAt = new Date(cand.tanggalTransaksi.getTime() + 20 * 60000);

    await prisma.transaction.update({
      where: { id: cand.id },
      data: {
        status: 'BATAL',
        sisaTagihan: '0.00',
        voidReason: reason,
        voidApprovedBy: admin.id,
      },
    });
    for (const l of cand.lines) {
      await applyStockMovement({
        productId: l.productId,
        tipe: 'VOID',
        qtyPerubahan: l.qtyBase,
        catatan: `Void ${cand.noNota} — ${reason}`,
        createdAt: voidAt,
      });
    }
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        aksi: 'VOID_TRANSAKSI',
        detail: `Membatalkan nota ${cand.noNota}. Alasan: ${reason}`,
        createdAt: voidAt,
      },
    });
    cand.status = 'BATAL';
  }

  // ==============================================================
  // 6. CICILAN BON & SISAKAN TEPAT 3 PELANGGAN DENGAN BON AKTIF
  // ==============================================================
  // Lunasi seluruh nota tempo lama terlebih dahulu
  for (const t of tempoCreatedList) {
    if (voidedIds.has(t.id)) continue;
    const total = Number(t.totalAkhir);
    const payDate = new Date(t.tanggalTransaksi.getTime() + 3 * 86400000);
    const safePayDate = payDate.getTime() > now.getTime() ? new Date(now.getTime() - 30 * 60000) : payDate;
    await prisma.debtPayment.create({
      data: {
        transactionId: t.id,
        userId: admin.id,
        tanggalBayar: safePayDate,
        jumlahBayar: toDec(total, 2),
        metodeBayar: pick(['TUNAI', 'TRANSFER', 'QRIS']),
      },
    });
    await prisma.transaction.update({
      where: { id: t.id },
      data: { status: 'LUNAS', sisaTagihan: '0.00' },
    });
    t.status = 'LUNAS';
  }

  // Buat 3 nota Tempo aktif pada 3 pelanggan berbeda:
  // (1) Terlambat 3 hari (dicicil sebagian)
  // (2) Jatuh tempo besok (+1 hari)
  // (3) Jatuh tempo 5 hari lagi (dicicil sebagian)
  const activeBonPlans = [
    {
      customer: customers[4], // CV Maju Jaya Konstruksi
      prodKey: 'semen_tr',
      qty: 12,
      daysAgo: 17,
      dueOffsetDays: -3, // Terlambat 3 hari
      paidRatio: 0.4,
      payMethod: 'TRANSFER',
    },
    {
      customer: customers[0], // Pak Budi Santoso
      prodKey: 'cat_dulux',
      qty: 4,
      daysAgo: 13,
      dueOffsetDays: 1, // Besok jatuh tempo
      paidRatio: 0,
      payMethod: null,
    },
    {
      customer: customers[5], // Mandor Eko Prasetyo
      prodKey: 'besi_10',
      qty: 15,
      daysAgo: 9,
      dueOffsetDays: 5, // 5 hari lagi
      paidRatio: 0.3,
      payMethod: 'TUNAI',
    },
  ];

  for (const bp of activeBonPlans) {
    const prod = productsByKey[bp.prodKey];
    const dt = dateAt(now, bp.daysAgo, 11, 20);
    const dueDt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + bp.dueOffsetDays,
      23,
      59,
      59,
      999
    );
    const harga = bp.customer.tipePelanggan === 'RESELLER' ? Number(prod.hargaReseller) : Number(prod.hargaEceran);
    const total = round2(bp.qty * harga);
    const paid = bp.paidRatio > 0 ? Math.round((total * bp.paidRatio) / 10000) * 10000 : 0;
    const sisa = round2(total - paid);
    const noNota = nextNota(dt);

    const txRow = await prisma.transaction.create({
      data: {
        noNota,
        tanggalTransaksi: dt,
        userId: admin.id,
        customerId: bp.customer.id,
        tipePembeli: bp.customer.tipePelanggan === 'RESELLER' ? 'RESELLER' : 'ECERAN',
        metodeBayar: 'TEMPO',
        subtotal: toDec(total, 2),
        diskon: '0.00',
        totalAkhir: toDec(total, 2),
        uangDiterima: '0.00',
        kembalian: '0.00',
        status: 'TEMPO',
        jatuhTempo: dueDt,
        sisaTagihan: toDec(sisa, 2),
        createdAt: dt,
        items: {
          create: [
            {
              productId: prod.id,
              namaSatuan: prod.satuanDasar,
              qty: toDec(bp.qty, 3),
              hargaSaatTransaksi: toDec(harga, 2),
              subtotal: toDec(total, 2),
            },
          ],
        },
      },
    });
    await applyStockMovement({
      productId: prod.id,
      tipe: 'KELUAR_PENJUALAN',
      qtyPerubahan: -bp.qty,
      catatan: `Penjualan bon ${noNota} — ${bp.customer.nama}`,
      createdAt: dt,
    });
    if (paid > 0) {
      await prisma.debtPayment.create({
        data: {
          transactionId: txRow.id,
          userId: admin.id,
          tanggalBayar: dateAt(now, Math.max(2, bp.daysAgo - 5), 14, 15),
          jumlahBayar: toDec(paid, 2),
          metodeBayar: bp.payMethod,
        },
      });
    }
    createdTransactions.push({ ...txRow, daysAgo: bp.daysAgo });
  }

  // ==============================================================
  // 7. 12 PENGIRIMAN (9 SAMPAI, 2 DIPROSES hari ini, 1 DIANTAR hari ini)
  // ==============================================================
  const nonVoidTx = createdTransactions.filter((t) => t.status !== 'BATAL');
  const todayTx = nonVoidTx.filter((t) => t.daysAgo === 0);
  const pastTx = nonVoidTx.filter((t) => t.daysAgo >= 2);
  const couriers = ['Pak Slamet', 'Mas Dedi', 'Pak Hendro'];
  const usedDeliveryTxIds = new Set();

  // 9 pengiriman historis SAMPAI
  for (let i = 0; i < 9 && i < pastTx.length; i += 1) {
    const idx = Math.floor((i + 0.3) * (pastTx.length / 9));
    const tx = pastTx[idx];
    if (!tx || usedDeliveryTxIds.has(tx.id)) continue;
    usedDeliveryTxIds.add(tx.id);
    const cust = customers.find((c) => c.id === tx.customerId) || pick(customers);
    await prisma.delivery.create({
      data: {
        transactionId: tx.id,
        alamatKirim: cust.alamat || 'Jl. Raya Utama No. 10',
        noHpPenerima: cust.noHp || '081234567890',
        namaKurir: pick(couriers),
        status: 'SAMPAI',
      },
    });
  }

  // 3 pengiriman aktif hari ini (2 DIPROSES + 1 DIANTAR)
  const activeDeliveryStatuses = ['DIPROSES', 'DIPROSES', 'DIANTAR'];
  for (let i = 0; i < 3 && i < todayTx.length; i += 1) {
    const tx = todayTx[i];
    if (usedDeliveryTxIds.has(tx.id)) continue;
    usedDeliveryTxIds.add(tx.id);
    const cust = customers.find((c) => c.id === tx.customerId) || pick(customers);
    await prisma.delivery.create({
      data: {
        transactionId: tx.id,
        alamatKirim: cust.alamat || 'Jl. Raya Utama No. 10',
        noHpPenerima: cust.noHp || '081234567890',
        namaKurir: activeDeliveryStatuses[i] === 'DIANTAR' ? 'Pak Slamet' : null,
        status: activeDeliveryStatuses[i],
      },
    });
  }

  // ==============================================================
  // 8. 4 RETUR & 4 STOCK OPNAME (Tercatat di stock_movements & audit_logs)
  // ==============================================================
  const returnPlans = [
    { key: 'kran_onda', tipe: 'PELANGGAN', qty: 2, daysAgo: 55, alasan: 'Pelanggan tukar ukuran kran' },
    { key: 'saklar_broco', tipe: 'PEMASOK', qty: 3, daysAgo: 40, alasan: 'Box saklar retak saat pengiriman' },
    { key: 'cat_kayu', tipe: 'PELANGGAN', qty: 1, daysAgo: 22, alasan: 'Salah beli warna cat' },
    { key: 'pipa_34', tipe: 'PEMASOK', qty: 2, daysAgo: 11, alasan: 'Ujung pipa penyok dari distributor' },
  ];

  for (const rp of returnPlans) {
    const prod = productsByKey[rp.key];
    const dt = dateAt(now, rp.daysAgo, 13, 30);
    const delta = rp.tipe === 'PELANGGAN' ? rp.qty : -rp.qty;
    await prisma.productReturn.create({
      data: {
        tipeRetur: rp.tipe,
        productId: prod.id,
        supplierId: rp.tipe === 'PEMASOK' ? suppliers[3].id : null,
        qty: toDec(rp.qty, 3),
        alasan: rp.alasan,
        approvedBy: admin.id,
        createdAt: dt,
      },
    });
    await applyStockMovement({
      productId: prod.id,
      tipe: rp.tipe === 'PELANGGAN' ? 'RETUR_PELANGGAN' : 'RETUR_PEMASOK',
      qtyPerubahan: delta,
      catatan: `Retur ${rp.tipe === 'PELANGGAN' ? 'pelanggan' : 'pemasok'} — ${rp.alasan}`,
      createdAt: dt,
    });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        aksi: rp.tipe === 'PELANGGAN' ? 'RETUR_PELANGGAN' : 'RETUR_PEMASOK',
        detail: `Retur ${rp.tipe}: "${prod.nama}" ${rp.qty} ${prod.satuanDasar}. Alasan: ${rp.alasan}`,
        createdAt: dt,
      },
    });
  }

  const opnamePlans = [
    { key: 'semen_gresik', selisih: -1, daysAgo: 62, catatan: '1 sak robek di gudang belakang' },
    { key: 'paku_kayu', selisih: 0.5, daysAgo: 35, catatan: 'Hasil timbang ulang stok rak paku' },
    { key: 'holo_4x4', selisih: -1, daysAgo: 16, catatan: '1 batang berkarat tidak layak jual' },
    { key: 'sekop_pasir', selisih: 1, daysAgo: 6, catatan: 'Ditemukan 1 unit terselip di gudang' },
  ];

  for (const op of opnamePlans) {
    const prod = productsByKey[op.key];
    const dt = dateAt(now, op.daysAgo, 16, 10);
    const stokSistem = stockMap.get(prod.id) || 0;
    const stokFisik = round3(stokSistem + op.selisih);
    await prisma.stockOpname.create({
      data: {
        productId: prod.id,
        userId: admin.id,
        approvedBy: admin.id,
        stokSistem: toDec(stokSistem, 3),
        stokFisik: toDec(stokFisik, 3),
        selisih: toDec(op.selisih, 3),
        catatan: op.catatan,
        createdAt: dt,
      },
    });
    await applyStockMovement({
      productId: prod.id,
      tipe: 'OPNAME',
      qtyPerubahan: op.selisih,
      catatan: `Stock Opname — ${op.catatan}`,
      createdAt: dt,
    });
    await prisma.auditLog.create({
      data: {
        userId: admin.id,
        aksi: 'STOCK_OPNAME',
        detail: `Opname "${prod.nama}": sistem ${stokSistem} -> fisik ${stokFisik} (${op.catatan})`,
        createdAt: dt,
      },
    });
  }

  // ==============================================================
  // 9. SIMPAN stok_saat_ini AKHIR KE TABEL products (100% COCOK)
  // ==============================================================
  for (const [productId, finalStok] of stockMap.entries()) {
    await prisma.product.update({
      where: { id: productId },
      data: { stokSaatIni: toDec(round3(finalStok), 3) },
    });
  }

  // ==============================================================
  // 10. RIWAYAT SHIFT HARIAN (TUTUP) + 1 SHIFT AKTIF HARI INI
  // ==============================================================
  const expenseLabels = [
    { keterangan: 'Beli bensin kurir', nominal: 35000 },
    { keterangan: 'Beli kertas struk thermal', nominal: 25000 },
    { keterangan: 'Makan siang bongkar semen', nominal: 60000 },
    { keterangan: 'Beli galon air minum toko', nominal: 20000 },
    { keterangan: 'Parkir & tips supir truk', nominal: 15000 },
  ];

  // Kelompokkan hari-hari transaksi (selain hari ini)
  const pastOperatingDays = [...new Set(createdTransactions.filter((t) => t.daysAgo >= 1).map((t) => t.daysAgo))].sort(
    (a, b) => b - a
  );

  // Pilih tepat 2 shift dengan selisih kecil
  const diffDay1 = pastOperatingDays[Math.floor(pastOperatingDays.length * 0.35)];
  const diffDay2 = pastOperatingDays[Math.floor(pastOperatingDays.length * 0.78)];

  for (const daysAgo of pastOperatingDays) {
    const waktuBuka = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 7, 30, 0, 0);
    const waktuTutup = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 17, 0, 0, 0);
    const modalAwal = 500000;

    // Hitung total penjualan tunai non-void pada window shift
    const tunaiSum = round2(
      createdTransactions
        .filter(
          (t) =>
            t.status !== 'BATAL' &&
            t.metodeBayar === 'TUNAI' &&
            t.tanggalTransaksi >= waktuBuka &&
            t.tanggalTransaksi <= waktuTutup
        )
        .reduce((acc, t) => acc + Number(t.totalAkhir), 0)
    );

    const expList = rng() < 0.45 ? [pick(expenseLabels)] : [];
    const expSum = round2(expList.reduce((acc, e) => acc + e.nominal, 0));

    let selisih = 0;
    let catatanSelisih = null;
    if (daysAgo === diffDay1) {
      selisih = -20000;
      catatanSelisih = 'Kurang uang kembalian pecahan kecil';
    } else if (daysAgo === diffDay2) {
      selisih = 10000;
      catatanSelisih = 'Kelebihan uang tip pelanggan belum terpisah';
    }

    const targetLaci = round2(modalAwal + tunaiSum - expSum);
    const uangFisik = round2(targetLaci + selisih);

    await prisma.cashierShift.create({
      data: {
        userId: admin.id,
        waktuBuka,
        waktuTutup,
        modalAwal: toDec(modalAwal, 2),
        totalPenjualanTunai: toDec(tunaiSum, 2),
        totalPengeluaranLaci: toDec(expSum, 2),
        uangFisikLaci: toDec(uangFisik, 2),
        selisih: toDec(selisih, 2),
        catatanSelisih,
        status: 'TUTUP',
        ...(expList.length > 0
          ? {
              expenses: {
                create: expList.map((e) => ({
                  userId: admin.id,
                  keterangan: e.keterangan,
                  nominal: toDec(e.nominal, 2),
                  createdAt: new Date(waktuBuka.getTime() + 4 * 3600000),
                })),
              },
            }
          : {}),
      },
    });
  }

  // 1 Shift AKTIF Hari Ini (status BUKA)
  const todayCashSum = round2(
    createdTransactions
      .filter(
        (t) =>
          t.daysAgo === 0 &&
          t.status !== 'BATAL' &&
          t.metodeBayar === 'TUNAI'
      )
      .reduce((acc, t) => acc + Number(t.totalAkhir), 0)
  );
  const todayExpNominal = 35000;
  const activeShift = await prisma.cashierShift.create({
    data: {
      userId: admin.id,
      waktuBuka: todayStart,
      modalAwal: '500000.00',
      totalPenjualanTunai: toDec(todayCashSum, 2),
      totalPengeluaranLaci: toDec(todayExpNominal, 2),
      status: 'BUKA',
      expenses: {
        create: [
          {
            userId: admin.id,
            keterangan: 'Beli bensin kurir',
            nominal: toDec(todayExpNominal, 2),
            createdAt: new Date(todayStart.getTime() + 15 * 60000),
          },
        ],
      },
    },
  });

  // ==============================================================
  // 11. VERIFIKASI KONSISTENSI MATEMATIKA MUTLAK
  // ==============================================================
  const movementSums = await prisma.$queryRaw`
    SELECT product_id, COALESCE(SUM(qty_perubahan), 0) AS total_mutasi
    FROM stock_movements
    GROUP BY product_id
  `;
  const mvMap = new Map(movementSums.map((r) => [Number(r.product_id), round3(r.total_mutasi)]));

  const allDbProducts = await prisma.product.findMany({ orderBy: { id: 'asc' } });
  const lowStockList = [];
  const outOfStockList = [];

  for (const p of allDbProducts) {
    const stok = round3(p.stokSaatIni);
    const min = round3(p.stokMinimum);
    const sumMv = mvMap.get(p.id) || 0;
    if (stok < 0) {
      throw new Error(`VERIFIKASI GAGAL: Stok negatif pada "${p.nama}" (${stok})`);
    }
    if (Math.abs(stok - sumMv) > 0.001) {
      throw new Error(`VERIFIKASI GAGAL: Stok "${p.nama}" (${stok}) != SUM mutasi (${sumMv})`);
    }
    if (stok <= 0) outOfStockList.push({ nama: p.nama, stok, min, satuan: p.satuanDasar });
    else if (stok <= min) lowStockList.push({ nama: p.nama, stok, min, satuan: p.satuanDasar });
  }

  // Ringkasan per bulan (3 bulan terakhir)
  const monthlyAgg = {};
  for (const t of await prisma.transaction.findMany({ where: { status: { not: 'BATAL' } } })) {
    const mk = monthKey(t.tanggalTransaksi);
    if (!monthlyAgg[mk]) monthlyAgg[mk] = { count: 0, omzet: 0 };
    monthlyAgg[mk].count += 1;
    monthlyAgg[mk].omzet = round2(monthlyAgg[mk].omzet + Number(t.totalAkhir));
  }

  const activeBons = await prisma.transaction.findMany({
    where: { status: 'TEMPO', sisaTagihan: { gt: 0 } },
    include: { customer: { select: { nama: true } } },
    orderBy: { jatuhTempo: 'asc' },
  });

  const todayCount = createdTransactions.filter((t) => t.daysAgo === 0 && t.status !== 'BATAL').length;
  const yesterdayCount = createdTransactions.filter((t) => t.daysAgo === 1 && t.status !== 'BATAL').length;
  const totalTxAll = await prisma.transaction.count();
  const totalVoidAll = await prisma.transaction.count({ where: { status: 'BATAL' } });
  const totalShiftsClosed = await prisma.cashierShift.count({ where: { status: 'TUTUP' } });
  const totalDeliveries = await prisma.delivery.count();
  const activeDeliveries = await prisma.delivery.count({ where: { status: { in: ['DIPROSES', 'DIANTAR'] } } });
  const poMenunggu = await prisma.purchaseOrder.count({ where: { status: 'MENUNGGU' } });
  const poSebagian = await prisma.purchaseOrder.count({ where: { status: 'SEBAGIAN_DITERIMA' } });

  console.log('\n=================================================');
  console.log('SEEDING SIMULASI 3 BULAN BERHASIL & TERVERIFIKASI');
  console.log('=================================================');
  console.log(`Stok 18 produk: 100% cocok dengan SUM(stock_movements)`);
  console.log(`Total Transaksi: ${totalTxAll} nota (${totalVoidAll} Void) | Hari Ini: ${todayCount} nota | Kemarin: ${yesterdayCount} nota`);
  console.log('\nRingkasan Omzet per Bulan (non-void):');
  for (const [mk, stat] of Object.entries(monthlyAgg).sort()) {
    console.log(`  - ${mk}: ${stat.count} transaksi | ${fmtRupiah(stat.omzet)}`);
  }
  console.log(`\nBon Aktif (${activeBons.length} nota / ${new Set(activeBons.map((b) => b.customerId)).size} pelanggan):`);
  for (const b of activeBons) {
    console.log(`  - ${b.noNota} | ${b.customer?.nama} | Sisa ${fmtRupiah(Number(b.sisaTagihan))} | JT: ${b.jatuhTempo?.toISOString().slice(0, 10)}`);
  }
  console.log(`\nBarang Hampir Habis (${lowStockList.length}):`);
  for (const p of lowStockList) console.log(`  - ${p.nama}: ${p.stok} / min ${p.min} ${p.satuan}`);
  console.log(`\nBarang Stok Habis (${outOfStockList.length}):`);
  for (const p of outOfStockList) console.log(`  - ${p.nama}: ${p.stok} ${p.satuan}`);
  console.log(`\nPO: 8 total (6 Selesai, ${poSebagian} Sebagian, ${poMenunggu} Menunggu)`);
  console.log(`Pengiriman: ${totalDeliveries} total (${activeDeliveries} aktif hari ini)`);
  console.log(`Shift Tutup: ${totalShiftsClosed} shift | Shift Aktif Hari Ini: #${activeShift.id} (Modal Rp 500.000, Tunai ${fmtRupiah(todayCashSum)}, Pengeluaran ${fmtRupiah(todayExpNominal)}, Target Laci ${fmtRupiah(500000 + todayCashSum - todayExpNominal)})`);
}

main()
  .catch((err) => {
    console.error('SEED_DUMMY_3M_ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
