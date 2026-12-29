const prisma = require('../lib/prisma');
const { toNum } = require('../lib/validators');
const { getLocalDayBounds } = require('../lib/date-code');
const { findActiveShiftWithRelations } = require('./shift.controller');
const { computeDueStatus } = require('./customer.controller');

async function getDashboardSummary(_req, res) {
  const now = new Date();
  const { start: todayStart, end: todayEnd } = getLocalDayBounds(now);

  const [
    activeShift,
    todayGroupedSales,
    activeTempoTransactions,
    lowStockCountRows,
    lowStockProducts,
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
    },
  });
}

module.exports = {
  getDashboardSummary,
};
