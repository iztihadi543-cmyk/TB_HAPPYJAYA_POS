const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const { toNum, formatLocalDate } = require('../lib/validators');
const { resolvePeriodRange } = require('../lib/date-code');
const { listTransactions } = require('./transaction.controller');
const { listShifts, buildShiftResponse } = require('./shift.controller');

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

function formatDateTimeExcel(dateInput) {
  if (!dateInput) return '';
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return '';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

function formatRangeFilenameSuffix(range) {
  const startStr = formatLocalDate(range.start);
  const endStr = formatLocalDate(range.end);
  return startStr === endStr ? startStr : `${startStr}_sd_${endStr}`;
}

function getMovementLabel(tipe) {
  switch (tipe) {
    case 'MASUK_KULAKAN':
      return 'Penerimaan PO';
    case 'KELUAR_PENJUALAN':
      return 'Penjualan';
    case 'RETUR_PELANGGAN':
      return 'Retur pelanggan';
    case 'RETUR_PEMASOK':
      return 'Retur pemasok';
    case 'OPNAME':
      return 'Opname';
    case 'VOID':
      return 'Void transaksi';
    default:
      return tipe;
  }
}

function sendCsv(res, filename, headers, rows, delimiter = ',') {
  const lines = [headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter)];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }
  const csvBody = `\uFEFF${lines.join('\r\n')}`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvBody);
}

/**
 * Tab 1: Laporan Uang Masuk / Ringkasan Penjualan & Ringkasan Harian
 */
async function getSalesSummaryReport(req, res) {
  const range = resolvePeriodRange(req.query || {}, { defaultMode: 'today' });

  const [groupedByMethod, activeAgg, voidAgg, debtPaymentsAgg, activeTxRows] =
    await Promise.all([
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
      prisma.transaction.findMany({
        where: {
          tanggalTransaksi: { gte: range.start, lte: range.end },
          status: { not: 'BATAL' },
        },
        select: {
          tanggalTransaksi: true,
          metodeBayar: true,
          totalAkhir: true,
        },
        orderBy: { tanggalTransaksi: 'desc' },
      }),
    ]);

  let tunai = 0;
  let transfer = 0;
  let qris = 0;
  let bonTempo = 0;
  let countTunai = 0;
  let countTransfer = 0;
  let countQris = 0;
  let countTempo = 0;

  for (const row of groupedByMethod) {
    const val = Number(row._sum.totalAkhir || 0);
    const cnt = row._count._all || 0;
    if (row.metodeBayar === 'TUNAI') {
      tunai += val;
      countTunai += cnt;
    } else if (row.metodeBayar === 'TRANSFER') {
      transfer += val;
      countTransfer += cnt;
    } else if (row.metodeBayar === 'QRIS') {
      qris += val;
      countQris += cnt;
    } else if (row.metodeBayar === 'TEMPO') {
      bonTempo += val;
      countTempo += cnt;
    }
  }

  // Ringkasan harian dikelompokkan berdasarkan tanggal lokal (bukan UTC)
  const dailyMap = new Map();
  for (const tx of activeTxRows) {
    const dayKey = formatLocalDate(new Date(tx.tanggalTransaksi));
    if (!dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, {
        tanggal: dayKey,
        jumlah_nota: 0,
        tunai: 0,
        transfer: 0,
        qris: 0,
        tempo: 0,
        total: 0,
      });
    }
    const bucket = dailyMap.get(dayKey);
    const val = Number(tx.totalAkhir || 0);
    bucket.jumlah_nota += 1;
    bucket.total = Number((bucket.total + val).toFixed(2));
    if (tx.metodeBayar === 'TUNAI') bucket.tunai = Number((bucket.tunai + val).toFixed(2));
    else if (tx.metodeBayar === 'TRANSFER')
      bucket.transfer = Number((bucket.transfer + val).toFixed(2));
    else if (tx.metodeBayar === 'QRIS') bucket.qris = Number((bucket.qris + val).toFixed(2));
    else if (tx.metodeBayar === 'TEMPO')
      bucket.tempo = Number((bucket.tempo + val).toFixed(2));
  }

  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    b.tanggal.localeCompare(a.tanggal)
  );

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
      jumlah_nota_per_metode: {
        tunai: countTunai,
        transfer: countTransfer,
        qris: countQris,
        bon_tempo: countTempo,
      },
      daily_breakdown: dailyBreakdown,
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
  const totalMasukSemua = Number(
    result.items.reduce((acc, it) => acc + it.total_masuk, 0).toFixed(3)
  );
  const totalKeluarSemua = Number(
    result.items.reduce((acc, it) => acc + it.total_keluar, 0).toFixed(3)
  );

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
        total_masuk_semua: totalMasukSemua,
        total_keluar_semua: totalKeluarSemua,
      },
      items: result.items,
    },
  });
}

/**
 * Ekspor CSV 1: Rekap Barang Masuk & Keluar
 * Kolom: No, Nama Barang, Kategori, Satuan, Total Masuk, Total Keluar, Selisih Periode, Stok Sekarang
 */
async function exportStockSummaryCsv(req, res) {
  const result = await buildStockSummaryResult(req.query || {});
  const delimiter = req.query.delimiter === ';' ? ';' : ',';

  const headers = [
    'No',
    'Nama Barang',
    'Kategori',
    'Satuan',
    'Total Masuk',
    'Total Keluar',
    'Selisih Periode',
    'Stok Sekarang',
  ];

  const rows = result.items.map((item, idx) => {
    const selisih = Number((item.total_masuk - item.total_keluar).toFixed(3));
    return [
      idx + 1,
      item.nama_barang,
      item.kategori_nama ?? '',
      item.satuan_dasar,
      item.total_masuk,
      item.total_keluar,
      selisih,
      item.stok_sekarang,
    ];
  });

  const filename = `rekap-barang-${formatRangeFilenameSuffix(result.range)}.csv`;
  sendCsv(res, filename, headers, rows, delimiter);
}

/**
 * Ekspor CSV 2: Detail Mutasi Stok per Tanggal
 * Kolom: No, Tanggal & Jam, Nama Barang, Kategori, Jenis Aktivitas, Masuk, Keluar, Satuan, Keterangan
 */
async function exportStockMovementsCsv(req, res) {
  const range = resolvePeriodRange(req.query || {}, { defaultMode: 'month' });
  const delimiter = req.query.delimiter === ';' ? ';' : ',';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const tipe =
    typeof req.query.tipe === 'string' ? req.query.tipe.trim().toUpperCase() : '';
  const productId = req.query.product_id ? Number(req.query.product_id) : null;
  const categoryId = req.query.category_id && req.query.category_id !== 'ALL'
    ? Number(req.query.category_id)
    : null;

  const where = {
    createdAt: { gte: range.start, lte: range.end },
  };

  if (
    [
      'MASUK_KULAKAN',
      'KELUAR_PENJUALAN',
      'RETUR_PELANGGAN',
      'RETUR_PEMASOK',
      'OPNAME',
      'VOID',
    ].includes(tipe)
  ) {
    where.tipe = tipe;
  }

  if (productId && Number.isInteger(productId) && productId > 0) {
    where.productId = productId;
  }

  if (categoryId && Number.isInteger(categoryId) && categoryId > 0) {
    where.product = { ...(where.product || {}), categoryId };
  }

  if (search) {
    where.OR = [
      { product: { nama: { contains: search } } },
      { catatan: { contains: search } },
    ];
  }

  const movements = await prisma.stockMovement.findMany({
    where,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: {
      product: {
        select: {
          nama: true,
          satuanDasar: true,
          category: { select: { nama: true } },
        },
      },
    },
  });

  const headers = [
    'No',
    'Tanggal & Jam',
    'Nama Barang',
    'Kategori',
    'Jenis Aktivitas',
    'Masuk',
    'Keluar',
    'Satuan',
    'Keterangan',
  ];

  const rows = movements.map((mv, idx) => {
    const qty = toNum(mv.qtyPerubahan);
    return [
      idx + 1,
      formatDateTimeExcel(mv.createdAt),
      mv.product ? mv.product.nama : '',
      mv.product?.category ? mv.product.category.nama : '',
      getMovementLabel(mv.tipe),
      qty > 0 ? qty : 0,
      qty < 0 ? Math.abs(qty) : 0,
      mv.product ? mv.product.satuanDasar : '',
      mv.catatan ?? '',
    ];
  });

  const filename = `mutasi-barang-${formatRangeFilenameSuffix(range)}.csv`;
  sendCsv(res, filename, headers, rows, delimiter);
}

/**
 * Ekspor CSV 3: Daftar Nota / Laporan Penjualan
 * Kolom: No, No. Nota, Tanggal & Jam, Pelanggan, Tipe Pembeli, Metode Bayar, Status, Jumlah Item, Rincian Barang, Subtotal (Rp), Diskon (Rp), Total Akhir (Rp), Sisa Bon (Rp), Alasan Batal
 * + baris TOTAL (khusus nota non-void) di akhir.
 */
async function exportTransactionsCsv(req, res) {
  const range = resolvePeriodRange(req.query || {}, { defaultMode: 'today' });
  const delimiter = req.query.delimiter === ';' ? ';' : ',';

  const where = {
    tanggalTransaksi: { gte: range.start, lte: range.end },
  };

  if (req.query.status && req.query.status !== 'ALL' && req.query.status !== 'SEMUA') {
    const status = String(req.query.status).trim().toUpperCase();
    if (['LUNAS', 'TEMPO', 'BATAL'].includes(status)) {
      where.status = status;
    }
  }

  if (req.query.metode_bayar && req.query.metode_bayar !== 'ALL') {
    const metode = String(req.query.metode_bayar).trim().toUpperCase();
    if (['TUNAI', 'TRANSFER', 'QRIS', 'TEMPO'].includes(metode)) {
      where.metodeBayar = metode;
    }
  }

  if (req.query.customer_id) {
    const cid = Number(req.query.customer_id);
    if (Number.isInteger(cid) && cid > 0) {
      where.customerId = cid;
    }
  }

  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (search) {
    where.OR = [
      { noNota: { contains: search } },
      { customer: { nama: { contains: search } } },
    ];
  }

  const txs = await prisma.transaction.findMany({
    where,
    orderBy: [{ tanggalTransaksi: 'asc' }, { id: 'asc' }],
    include: {
      customer: { select: { nama: true } },
      items: {
        include: {
          product: { select: { nama: true } },
        },
      },
    },
  });

  const headers = [
    'No',
    'No. Nota',
    'Tanggal & Jam',
    'Pelanggan',
    'Tipe Pembeli',
    'Metode Bayar',
    'Status',
    'Jumlah Item',
    'Rincian Barang',
    'Subtotal (Rp)',
    'Diskon (Rp)',
    'Total Akhir (Rp)',
    'Sisa Bon (Rp)',
    'Alasan Batal',
  ];

  let sumSubtotal = 0;
  let sumDiskon = 0;
  let sumTotalAkhir = 0;
  let sumSisaBon = 0;
  let sumItems = 0;

  const statusLabel = (s) => {
    if (s === 'LUNAS') return 'Selesai';
    if (s === 'TEMPO') return 'Belum Lunas';
    if (s === 'BATAL') return 'Dibatalkan';
    return s;
  };

  const rows = txs.map((tx, idx) => {
    const subtotal = toNum(tx.subtotal);
    const diskon = toNum(tx.diskon);
    const totalAkhir = toNum(tx.totalAkhir);
    const sisaBon = toNum(tx.sisaTagihan);
    const itemCount = tx.items.length;
    const rincian = tx.items
      .map(
        (it) =>
          `${it.product ? it.product.nama : 'Barang'} (${toNum(it.qty)} ${it.namaSatuan})`
      )
      .join('; ');

    if (tx.status !== 'BATAL') {
      sumSubtotal = Number((sumSubtotal + subtotal).toFixed(2));
      sumDiskon = Number((sumDiskon + diskon).toFixed(2));
      sumTotalAkhir = Number((sumTotalAkhir + totalAkhir).toFixed(2));
      sumSisaBon = Number((sumSisaBon + sisaBon).toFixed(2));
      sumItems += itemCount;
    }

    return [
      idx + 1,
      tx.noNota,
      formatDateTimeExcel(tx.tanggalTransaksi),
      tx.customer ? tx.customer.nama : 'Umum',
      tx.tipePembeli === 'RESELLER' ? 'Reseller' : 'Eceran',
      tx.metodeBayar,
      statusLabel(tx.status),
      itemCount,
      rincian,
      subtotal,
      diskon,
      totalAkhir,
      sisaBon,
      tx.voidReason ?? '',
    ];
  });

  // Baris ringkasan TOTAL (khusus nota non-void)
  rows.push([
    '',
    'TOTAL',
    '',
    '',
    '',
    '',
    'Non-Void',
    sumItems,
    '',
    sumSubtotal,
    sumDiskon,
    sumTotalAkhir,
    sumSisaBon,
    '',
  ]);

  const filename = `laporan-penjualan-${formatRangeFilenameSuffix(range)}.csv`;
  sendCsv(res, filename, headers, rows, delimiter);
}

/**
 * Ekspor CSV 4: Catatan Tutup Kasir / Riwayat Shift
 * Kolom: No, Waktu Buka, Waktu Tutup, Modal Awal (Rp), Penjualan Tunai (Rp), Pengeluaran Laci (Rp), Target Laci (Rp), Uang Fisik (Rp), Selisih (Rp), Catatan
 */
async function exportShiftsCsv(req, res) {
  const range = resolvePeriodRange(req.query || {}, { defaultMode: 'month' });
  const delimiter = req.query.delimiter === ';' ? ';' : ',';
  const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;

  const where = {
    waktuBuka: { gte: range.start, lte: range.end },
  };
  if (status === 'BUKA' || status === 'TUTUP') {
    where.status = status;
  }

  const shifts = await prisma.cashierShift.findMany({
    where,
    orderBy: { waktuBuka: 'asc' },
    include: {
      user: { select: { id: true, nama: true, username: true } },
      expenses: { orderBy: { createdAt: 'desc' } },
    },
  });

  const formattedShifts = await Promise.all(
    shifts.map((sh) => buildShiftResponse(prisma, sh))
  );

  const headers = [
    'No',
    'Waktu Buka',
    'Waktu Tutup',
    'Modal Awal (Rp)',
    'Penjualan Tunai (Rp)',
    'Pengeluaran Laci (Rp)',
    'Target Laci (Rp)',
    'Uang Fisik (Rp)',
    'Selisih (Rp)',
    'Catatan',
  ];

  const rows = formattedShifts.map((sh, idx) => [
    idx + 1,
    formatDateTimeExcel(sh.waktu_buka),
    sh.waktu_tutup ? formatDateTimeExcel(sh.waktu_tutup) : 'Aktif',
    sh.modal_awal,
    sh.total_penjualan_tunai,
    sh.total_pengeluaran_laci,
    sh.target_uang_laci,
    sh.uang_fisik_laci !== null ? sh.uang_fisik_laci : '',
    sh.selisih !== null ? sh.selisih : '',
    sh.catatan_selisih ?? '',
  ]);

  const filename = `riwayat-shift-${formatRangeFilenameSuffix(range)}.csv`;
  sendCsv(res, filename, headers, rows, delimiter);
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
  exportStockMovementsCsv,
  exportTransactionsCsv,
  exportShiftsCsv,
  listReportTransactions: listTransactions,
  listReportShifts: listShifts,
  listAuditLogs,
};
