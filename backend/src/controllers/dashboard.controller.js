const prisma = require('../lib/prisma');
const { toNum, formatLocalDate } = require('../lib/validators');
const { getLocalDayBounds } = require('../lib/date-code');
const { findActiveShiftWithRelations } = require('./shift.controller');
const { computeDueStatus } = require('./customer.controller');

const SHORT_DAY_NAMES = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

async function getDashboardSummary(_req, res) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getLocalDayBounds(now);
  const sevenDaysStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);

  const [
    activeShift,
    todayGroupedSales,
    activeTempoTransactions,
    lowStockCountRows,
    lowStockProducts,
    last7DaysTransactions,
    recentTransactions,
    categoryStockRows,
  ] = await Promise.all([
    findActiveShiftWithRelations(prisma),
    prisma.transaction.groupBy({
      by: ['metodeBayar'],
      where: {
        tanggalTransaksi: { gte: todayStart, lte: todayEnd },
        status: { not: 'BATAL' },
      },
      _sum: { totalAkhir: true },
      _count: { _all: true },
    }),
    prisma.transaction.findMany({
      where: {
        status: 'TEMPO',
        sisaTagihan: { gt: 0 },
      },
      orderBy: [{ jatuhTempo: 'asc' }, { tanggalTransaksi: 'asc' }],
      include: {
        customer: { select: { id: true, nama: true, noHp: true, tipePelanggan: true } },
      },
    }),
    prisma.$queryRaw`
      SELECT COUNT(*) AS total_low
      FROM products
      WHERE is_active = 1
        AND stok_saat_ini <= stok_minimum
    `,
    prisma.$queryRaw`
      SELECT
        p.id,
        p.nama,
        p.satuan_dasar,
        p.stok_saat_ini,
        p.stok_minimum,
        c.nama AS kategori_nama
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1
        AND p.stok_saat_ini <= p.stok_minimum
      ORDER BY p.stok_saat_ini ASC, p.nama ASC
      LIMIT 10
    `,
    prisma.transaction.findMany({
      where: {
        tanggalTransaksi: { gte: sevenDaysStart, lte: todayEnd },
        status: { not: 'BATAL' },
      },
      select: {
        tanggalTransaksi: true,
        totalAkhir: true,
      },
    }),
    prisma.transaction.findMany({
      where: {
        status: { not: 'BATAL' },
      },
      orderBy: { tanggalTransaksi: 'desc' },
      take: 6,
      include: {
        customer: { select: { nama: true } },
      },
    }),
    prisma.$queryRaw`
      SELECT
        c.id,
        c.nama,
        COUNT(p.id) AS jumlah_barang,
        COALESCE(SUM(p.stok_saat_ini), 0) AS total_stok
      FROM categories c
      LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
      GROUP BY c.id, c.nama
      ORDER BY jumlah_barang DESC, c.nama ASC
    `,
  ]);

  let todayTotal = 0;
  let todayCount = 0;
  let todayTunai = 0;
  let todayTransfer = 0;
  let todayQris = 0;
  let todayTempo = 0;

  for (const row of todayGroupedSales) {
    const sum = Number(row._sum.totalAkhir || 0);
    todayTotal += sum;
    todayCount += row._count._all;
    if (row.metodeBayar === 'TUNAI') todayTunai += sum;
    else if (row.metodeBayar === 'TRANSFER') todayTransfer += sum;
    else if (row.metodeBayar === 'QRIS') todayQris += sum;
    else if (row.metodeBayar === 'TEMPO') todayTempo += sum;
  }

  let totalBonAktif = 0;
  const distinctBonCustomers = new Set();

  const bonJatuhTempoItems = activeTempoTransactions.map((t) => {
    const sisa = Number(t.sisaTagihan);
    totalBonAktif += sisa;
    if (t.customerId) distinctBonCustomers.add(t.customerId);
    const dueInfo = computeDueStatus(t.jatuhTempo, sisa, now);

    return {
      transaction_id: t.id,
      no_nota: t.noNota,
      customer_id: t.customerId,
      nama_pelanggan: t.customer ? t.customer.nama : 'Pelanggan',
      no_hp: t.customer ? t.customer.noHp : null,
      sisa_tagihan: Number(sisa.toFixed(2)),
      jatuh_tempo: t.jatuhTempo,
      status_jatuh_tempo: dueInfo.status_bon,
      label_jatuh_tempo: dueInfo.label_bon,
      hari_tersisa: dueInfo.hari_tersisa,
    };
  });

  // Agregasi grafik penjualan 7 hari terakhir (kronologis)
  const dayBuckets = new Map();
  const todayKey = formatLocalDate(now);
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = formatLocalDate(d);
    dayBuckets.set(key, {
      tanggal: key,
      label_hari: SHORT_DAY_NAMES[d.getDay()],
      total: 0,
      jumlah_nota: 0,
      is_today: key === todayKey,
    });
  }

  for (const tx of last7DaysTransactions) {
    const key = formatLocalDate(new Date(tx.tanggalTransaksi));
    const bucket = dayBuckets.get(key);
    if (bucket) {
      bucket.total = Number((bucket.total + Number(tx.totalAkhir || 0)).toFixed(2));
      bucket.jumlah_nota += 1;
    }
  }

  const totalLowStock = Number(lowStockCountRows[0]?.total_low || 0);

  res.json({
    success: true,
    data: {
      active_shift: activeShift,
      penjualan_hari_ini: {
        total: Number(todayTotal.toFixed(2)),
        jumlah_nota: todayCount,
        tunai: Number(todayTunai.toFixed(2)),
        tempo: Number(todayTempo.toFixed(2)),
      },
      uang_tunai_di_laci: {
        total: activeShift
          ? activeShift.target_uang_laci
          : Number(todayTunai.toFixed(2)),
        penjualan_tunai_hari_ini: Number(todayTunai.toFixed(2)),
        target_uang_laci_aktif: activeShift ? activeShift.target_uang_laci : null,
      },
      transfer_qris_hari_ini: {
        total: Number((todayTransfer + todayQris).toFixed(2)),
        transfer: Number(todayTransfer.toFixed(2)),
        qris: Number(todayQris.toFixed(2)),
      },
      total_bon_aktif: {
        total: Number(totalBonAktif.toFixed(2)),
        jumlah_pelanggan: distinctBonCustomers.size,
        jumlah_nota: activeTempoTransactions.length,
      },
      barang_hampir_habis: {
        total_count: totalLowStock,
        items: lowStockProducts.map((p) => {
          const stok = toNum(p.stok_saat_ini);
          const min = toNum(p.stok_minimum);
          return {
            id: Number(p.id),
            nama: p.nama,
            kategori_nama: p.kategori_nama || null,
            satuan_dasar: p.satuan_dasar,
            stok_saat_ini: stok,
            stok_minimum: min,
            status_stok: stok <= 0 ? 'HABIS' : 'HAMPIR_HABIS',
          };
        }),
      },
      bon_jatuh_tempo: {
        total_count: bonJatuhTempoItems.length,
        items: bonJatuhTempoItems.slice(0, 10),
      },
      penjualan_7_hari: Array.from(dayBuckets.values()),
      transaksi_terakhir: recentTransactions.map((t) => ({
        id: t.id,
        no_nota: t.noNota,
        tanggal_transaksi: t.tanggalTransaksi,
        pelanggan_nama: t.customer ? t.customer.nama : 'Umum',
        metode_bayar: t.metodeBayar,
        total_akhir: toNum(t.totalAkhir),
        status: t.status,
      })),
      stok_per_kategori: categoryStockRows.map((c) => ({
        id: Number(c.id),
        nama: c.nama,
        jumlah_barang: Number(c.jumlah_barang || 0),
        total_stok: Number(Number(c.total_stok || 0).toFixed(3)),
      })),
    },
  });
}

module.exports = {
  getDashboardSummary,
};
