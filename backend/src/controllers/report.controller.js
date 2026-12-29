const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const { toNum, formatLocalDate } = require('../lib/validators');
const { resolvePeriodRange } = require('../lib/date-code');
const { listTransactions } = require('./transaction.controller');
const { listShifts } = require('./shift.controller');

/**
 * Tab 1: Laporan Ringkasan Penjualan & Penerimaan per Periode
 */
async function getSalesSummaryReport(req, res) {
  const range = resolvePeriodRange(req.query || {}, { defaultMode: 'today' });

  const [groupedByMethod, activeAgg, voidAgg, debtPaymentsAgg] = await Promise.all([
    prisma.transaction.groupBy({
      by: ['metodeBayar'],
      where: {
        tanggalTransaksi: { gte: range.start, lte: range.end },
        status: { not: 'BATAL' },
      },
      _sum: { totalAkhir: true },
      _count: { _all: true },
    }),
    prisma.transaction.aggregate({
      where: {
        tanggalTransaksi: { gte: range.start, lte: range.end },
        status: { not: 'BATAL' },
      },
      _sum: {
        subtotal: true,
        diskon: true,
        totalAkhir: true,
        sisaTagihan: true,
      },
      _count: { _all: true },
    }),
    prisma.transaction.aggregate({
      where: {
        tanggalTransaksi: { gte: range.start, lte: range.end },
        status: 'BATAL',
      },
      _sum: { totalAkhir: true },
      _count: { _all: true },
    }),
    prisma.debtPayment.aggregate({
      where: {
        tanggalBayar: { gte: range.start, lte: range.end },
      },
      _sum: { jumlahBayar: true },
      _count: { _all: true },
    }),
  ]);

  let tunai = 0;
  let transfer = 0;
  let qris = 0;
  let bonTempo = 0;

  for (const row of groupedByMethod) {
    const val = Number(row._sum.totalAkhir || 0);
    if (row.metodeBayar === 'TUNAI') tunai += val;
    else if (row.metodeBayar === 'TRANSFER') transfer += val;
    else if (row.metodeBayar === 'QRIS') qris += val;
    else if (row.metodeBayar === 'TEMPO') bonTempo += val;
  }

  const totalPenjualan = Number(Number(activeAgg._sum.totalAkhir || 0).toFixed(2));
  const belumDiterima = Number(Number(activeAgg._sum.sisaTagihan || 0).toFixed(2));
  const sudahDiterima = Number(Math.max(0, totalPenjualan - belumDiterima).toFixed(2));

  res.json({
    success: true,
    data: {
      periode: {
        mode: range.mode,
        start_date: range.start,
        end_date: range.end,
        month: range.month || null,
        year: range.year || null,
      },
      total_penjualan: totalPenjualan,
      total_subtotal: Number(Number(activeAgg._sum.subtotal || 0).toFixed(2)),
      total_diskon: Number(Number(activeAgg._sum.diskon || 0).toFixed(2)),
      jumlah_nota: activeAgg._count._all,
      penjualan_per_metode: {
        tunai: Number(tunai.toFixed(2)),
        transfer: Number(transfer.toFixed(2)),
        qris: Number(qris.toFixed(2)),
        transfer_qris: Number((transfer + qris).toFixed(2)),
        bon_tempo: Number(bonTempo.toFixed(2)),
      },
      rekap_penerimaan: {
        sudah_diterima: sudahDiterima,
        belum_diterima: belumDiterima,
        total: totalPenjualan,
        cicilan_diterima_periode: Number(
          Number(debtPaymentsAgg._sum.jumlahBayar || 0).toFixed(2)
        ),
        jumlah_cicilan_periode: debtPaymentsAgg._count._all,
      },
      nota_dibatalkan: {
        jumlah_nota: voidAgg._count._all,
        total_nilai: Number(Number(voidAgg._sum.totalAkhir || 0).toFixed(2)),
      },
    },
  });
}

/**
 * Hitung Rekap Keluar Masuk Barang dari tabel stock_movements & products
 * tanpa mengubah schema Prisma.
 */
async function buildStockSummaryResult(query = {}) {
  const range = resolvePeriodRange(query, { defaultMode: 'month' });
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const onlyMoved =
    query.only_moved === 'true' ||
    query.only_moved === '1' ||
    query.only_moved === true;

  const productWhere = { isActive: true };
  if (query.category_id && query.category_id !== 'ALL') {
    const categoryId = Number(query.category_id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError(400, 'Filter category_id tidak valid.');
    }
    productWhere.categoryId = categoryId;
  }

  if (search) {
    productWhere.OR = [
      { nama: { contains: search } },
      { merek: { contains: search } },
      { lokasiRak: { contains: search } },
    ];
  }

  const [products, movementSums] = await Promise.all([
    prisma.product.findMany({
      where: productWhere,
      orderBy: { nama: 'asc' },
      include: { category: true },
    }),
    prisma.$queryRaw`
      SELECT
        product_id,
        COALESCE(SUM(CASE WHEN qty_perubahan > 0 THEN qty_perubahan ELSE 0 END), 0) AS total_masuk,
        COALESCE(SUM(CASE WHEN qty_perubahan < 0 THEN ABS(qty_perubahan) ELSE 0 END), 0) AS total_keluar
      FROM stock_movements
      WHERE created_at >= ${range.start}
        AND created_at <= ${range.end}
      GROUP BY product_id
    `,
  ]);

  const movementMap = new Map();
  for (const row of movementSums) {
    movementMap.set(Number(row.product_id), {
      total_masuk: Number(Number(row.total_masuk || 0).toFixed(3)),
      total_keluar: Number(Number(row.total_keluar || 0).toFixed(3)),
    });
  }

  let items = products.map((p) => {
    const mv = movementMap.get(p.id) || { total_masuk: 0, total_keluar: 0 };
    const bergerak = mv.total_masuk > 0 || mv.total_keluar > 0;
    return {
      product_id: p.id,
      nama_barang: p.nama,
      category_id: p.categoryId,
      kategori_nama: p.category ? p.category.nama : null,
      merek: p.merek,
      lokasi_rak: p.lokasiRak,
      satuan_dasar: p.satuanDasar,
      total_masuk: mv.total_masuk,
      total_keluar: mv.total_keluar,
      stok_sekarang: toNum(p.stokSaatIni),
      bergerak,
    };
  });

  const totalBarangBergerak = items.filter((i) => i.bergerak).length;
  if (onlyMoved) {
    items = items.filter((i) => i.bergerak);
  }

  return {
    range,
    only_moved: onlyMoved,
    total_barang_bergerak: totalBarangBergerak,
    items,
  };
}

/**
 * Tab 2: GET /api/reports/stock-summary
 */
async function getStockSummaryReport(req, res) {
  const result = await buildStockSummaryResult(req.query || {});

  res.json({
    success: true,
    data: {
      periode: {
        mode: result.range.mode,
        start_date: result.range.start,
        end_date: result.range.end,
        month: result.range.month || result.range.start.getMonth() + 1,
        year: result.range.year || result.range.start.getFullYear(),
      },
      only_moved: result.only_moved,
      summary: {
        jumlah_ditampilkan: result.items.length,
        jumlah_barang_bergerak: result.total_barang_bergerak,
      },
      items: result.items,
    },
  });
}

function escapeCsvCell(value, delimiter = ',') {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Tab 2 CSV Export: GET /api/reports/stock-summary/export (wajib UTF-8 BOM \uFEFF)
 */
async function exportStockSummaryCsv(req, res) {
  const result = await buildStockSummaryResult(req.query || {});
  const delimiter = req.query.delimiter === ';' ? ';' : ',';

  const headers = [
    'Nama Barang',
    'Kategori',
    'Satuan Dasar',
    'Total Masuk',
    'Total Keluar',
    'Stok Sekarang',
  ];

  const lines = [headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter)];

  for (const item of result.items) {
    const row = [
      item.nama_barang,
      item.kategori_nama ?? '',
      item.satuan_dasar,
      item.total_masuk,
      item.total_keluar,
      item.stok_sekarang,
    ];
    lines.push(row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }

  const csvBody = `\uFEFF${lines.join('\r\n')}`;

  let filenameSuffix;
  if (result.range.mode === 'month') {
    const y = result.range.year || result.range.start.getFullYear();
    const m = String(
      result.range.month || result.range.start.getMonth() + 1
    ).padStart(2, '0');
    filenameSuffix = `${y}-${m}`;
  } else {
    filenameSuffix = `${formatLocalDate(result.range.start)}_${formatLocalDate(result.range.end)}`;
  }

  const filename = `rekap-barang-tb-happy-jaya-${filenameSuffix}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvBody);
}

/**
 * Audit Log Viewer: GET /api/reports/audit-logs
 */
async function listAuditLogs(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const aksi = typeof req.query.aksi === 'string' ? req.query.aksi.trim() : '';

  const where = {};
  if (aksi) {
    where.aksi = aksi;
  }
  if (
    req.query.date ||
    req.query.start_date ||
    req.query.end_date ||
    req.query.month ||
    req.query.year
  ) {
    const { start, end } = resolvePeriodRange(req.query);
    where.createdAt = { gte: start, lte: end };
  }
  if (search) {
    where.OR = [
      { aksi: { contains: search } },
      { detail: { contains: search } },
      { user: { nama: { contains: search } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, nama: true, username: true } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((log) => ({
        id: log.id,
        user_id: log.userId,
        dicatat_oleh: log.user ? log.user.nama : null,
        aksi: log.aksi,
        detail: log.detail,
        created_at: log.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
}

module.exports = {
  getSalesSummaryReport,
  getStockSummaryReport,
  exportStockSummaryCsv,
  listReportTransactions: listTransactions,
  listReportShifts: listShifts,
  listAuditLogs,
};
