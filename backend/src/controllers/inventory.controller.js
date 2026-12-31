const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const {
  normalizeNumericInput,
  normalizeNullableNumericInput,
  toNum,
  toDecStr,
} = require('../lib/validators');
const {
  resolvePeriodRange,
  formatCodeDatePart,
  resolveUnitConversion,
} = require('../lib/date-code');

const opnameSchema = z
  .object({
    product_id: z.any().optional(),
    productId: z.any().optional(),
    stok_fisik: z.any().optional(),
    stokFisik: z.any().optional(),
    alasan: z.string().optional(),
    catatan: z.string().optional(),
  })
  .transform((data, ctx) => {
    const rawProdId = data.product_id !== undefined ? data.product_id : data.productId;
    const productId = normalizeNumericInput(rawProdId);
    if (!Number.isInteger(productId) || productId <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_id'],
        message: 'Barang wajib dipilih.',
      });
      return z.NEVER;
    }

    const rawFisik = data.stok_fisik !== undefined ? data.stok_fisik : data.stokFisik;
    const stokFisik = normalizeNumericInput(rawFisik);
    if (
      stokFisik === undefined ||
      stokFisik === null ||
      typeof stokFisik !== 'number' ||
      Number.isNaN(stokFisik) ||
      stokFisik < 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['stok_fisik'],
        message: 'Stok fisik wajib diisi berupa angka minimal 0.',
      });
      return z.NEVER;
    }

    const alasan = (data.alasan ?? data.catatan ?? '').trim();
    if (!alasan) {
      ctx.addIssue({
        code: 'custom',
        path: ['alasan'],
        message: 'Alasan penyesuaian stok (Stock Opname) wajib diisi.',
      });
      return z.NEVER;
    }

    return {
      product_id: productId,
      stok_fisik: Number(stokFisik.toFixed(3)),
      alasan,
    };
  });

const returnSchema = z
  .object({
    tipe_retur: z.string().optional(),
    tipeRetur: z.string().optional(),
    product_id: z.any().optional(),
    productId: z.any().optional(),
    qty: z.any().optional(),
    jumlah: z.any().optional(),
    nama_satuan: z.string().optional(),
    namaSatuan: z.string().optional(),
    transaction_id: z.any().optional(),
    transactionId: z.any().optional(),
    no_nota: z.string().optional(),
    referensi_nota: z.string().optional(),
    supplier_id: z.any().optional(),
    supplierId: z.any().optional(),
    penyesuaian_uang: z.any().optional(),
    penyesuaianUang: z.any().optional(),
    alasan: z.string().optional(),
  })
  .transform((data, ctx) => {
    const rawTipe = String(data.tipe_retur ?? data.tipeRetur ?? '')
      .trim()
      .toUpperCase();
    let tipeRetur = null;
    if (rawTipe === 'PELANGGAN' || rawTipe === 'DARI_PELANGGAN') {
      tipeRetur = 'PELANGGAN';
    } else if (rawTipe === 'PEMASOK' || rawTipe === 'KE_PEMASOK') {
      tipeRetur = 'PEMASOK';
    }

    if (!tipeRetur) {
      ctx.addIssue({
        code: 'custom',
        path: ['tipe_retur'],
        message: 'Jenis retur wajib dipilih (PELANGGAN atau PEMASOK).',
      });
      return z.NEVER;
    }

    const rawProdId = data.product_id !== undefined ? data.product_id : data.productId;
    const productId = normalizeNumericInput(rawProdId);
    if (!Number.isInteger(productId) || productId <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_id'],
        message: 'Barang yang diretur wajib dipilih.',
      });
      return z.NEVER;
    }

    const rawQty = data.qty !== undefined ? data.qty : data.jumlah;
    const qty = normalizeNumericInput(rawQty);
    if (qty === undefined || qty === null || typeof qty !== 'number' || Number.isNaN(qty) || qty <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['qty'],
        message: 'Jumlah barang yang diretur harus lebih dari 0.',
      });
      return z.NEVER;
    }

    const alasan = (data.alasan ?? '').trim();
    if (!alasan) {
      ctx.addIssue({
        code: 'custom',
        path: ['alasan'],
        message: 'Alasan retur barang wajib diisi.',
      });
      return z.NEVER;
    }

    const rawTxId =
      data.transaction_id !== undefined ? data.transaction_id : data.transactionId;
    let transactionId = null;
    if (rawTxId !== undefined && rawTxId !== null && rawTxId !== '') {
      const parsedTx = normalizeNumericInput(rawTxId);
      if (!Number.isInteger(parsedTx) || parsedTx <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['transaction_id'],
          message: 'ID nota transaksi tidak valid.',
        });
        return z.NEVER;
      }
      transactionId = parsedTx;
    }

    const noNota = (data.no_nota ?? data.referensi_nota ?? '').trim() || null;

    const rawSupId =
      data.supplier_id !== undefined ? data.supplier_id : data.supplierId;
    let supplierId = null;
    if (rawSupId !== undefined && rawSupId !== null && rawSupId !== '') {
      const parsedSup = normalizeNumericInput(rawSupId);
      if (!Number.isInteger(parsedSup) || parsedSup <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['supplier_id'],
          message: 'ID pemasok tidak valid.',
        });
        return z.NEVER;
      }
      supplierId = parsedSup;
    }

    const rawUang =
      data.penyesuaian_uang !== undefined ? data.penyesuaian_uang : data.penyesuaianUang;
    const penyesuaianUang = normalizeNullableNumericInput(rawUang);
    if (
      penyesuaianUang !== null &&
      (typeof penyesuaianUang !== 'number' ||
        Number.isNaN(penyesuaianUang) ||
        penyesuaianUang < 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['penyesuaian_uang'],
        message: 'Nominal penyesuaian uang tidak valid.',
      });
      return z.NEVER;
    }

    return {
      tipe_retur: tipeRetur,
      product_id: productId,
      qty: Number(qty.toFixed(3)),
      nama_satuan: (data.nama_satuan ?? data.namaSatuan ?? '').trim() || null,
      transaction_id: transactionId,
      no_nota: noNota,
      supplier_id: supplierId,
      penyesuaian_uang:
        penyesuaianUang !== null ? Number(penyesuaianUang.toFixed(2)) : null,
      alasan,
    };
  });

function formatReturnCode(ret) {
  const dt = ret.createdAt ? new Date(ret.createdAt) : new Date();
  return `RT-${formatCodeDatePart(dt)}-${String(ret.id).padStart(3, '0')}`;
}

async function listStockAlerts(req, res) {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const categoryId = req.query.category_id ? Number(req.query.category_id) : null;
  const statusFilter =
    typeof req.query.status_stok === 'string'
      ? req.query.status_stok.trim().toUpperCase()
      : '';

  const lowStockRows = await prisma.$queryRaw`
    SELECT id FROM products
    WHERE is_active = 1
      AND stok_saat_ini <= stok_minimum
  `;
  const lowIds = lowStockRows.map((r) => Number(r.id));

  const where = {
    isActive: true,
    id: { in: lowIds.length > 0 ? lowIds : [-1] },
  };

  if (categoryId && Number.isInteger(categoryId) && categoryId > 0) {
    where.categoryId = categoryId;
  }

  if (statusFilter === 'HABIS') {
    where.stokSaatIni = { lte: 0 };
  } else if (statusFilter === 'HAMPIR_HABIS') {
    where.stokSaatIni = { gt: 0 };
  }

  if (search) {
    where.OR = [
      { nama: { contains: search } },
      { merek: { contains: search } },
    ];
  }

  const [items, summaryRows, totalKategori] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy: [{ stokSaatIni: 'asc' }, { nama: 'asc' }],
      include: { category: true },
    }),
    prisma.$queryRaw`
      SELECT
        COUNT(*) AS barang_aktif,
        COALESCE(SUM(CASE WHEN stok_saat_ini <= 0 THEN 1 ELSE 0 END), 0) AS stok_habis,
        COALESCE(SUM(CASE WHEN stok_saat_ini > 0 AND stok_saat_ini <= stok_minimum THEN 1 ELSE 0 END), 0) AS hampir_habis
      FROM products
      WHERE is_active = 1
    `,
    prisma.category.count(),
  ]);

  const sum = summaryRows[0] || { barang_aktif: 0, stok_habis: 0, hampir_habis: 0 };

  res.json({
    success: true,
    data: {
      items: items.map((p) => {
        const stok = toNum(p.stokSaatIni);
        const min = toNum(p.stokMinimum);
        return {
          id: p.id,
          nama: p.nama,
          merek: p.merek,
          lokasi_rak: p.lokasiRak,
          category_id: p.categoryId,
          kategori_nama: p.category ? p.category.nama : null,
          satuan_dasar: p.satuanDasar,
          stok_saat_ini: stok,
          stok_minimum: min,
          status_stok: stok <= 0 ? 'HABIS' : 'HAMPIR_HABIS',
        };
      }),
      summary: {
        barang_aktif: Number(sum.barang_aktif || 0),
        hampir_habis: Number(sum.hampir_habis || 0),
        stok_habis: Number(sum.stok_habis || 0),
        total_kategori: Number(totalKategori || 0),
      },
    },
  });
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

async function listStockMovements(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const tipe =
    typeof req.query.tipe === 'string' ? req.query.tipe.trim().toUpperCase() : '';
  const productId = req.query.product_id ? Number(req.query.product_id) : null;

  const where = {};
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

  if (
    req.query.month ||
    req.query.year ||
    req.query.start_date ||
    req.query.end_date ||
    req.query.date ||
    req.query.period
  ) {
    const { start, end } = resolvePeriodRange(req.query);
    where.createdAt = { gte: start, lte: end };
  }

  if (search) {
    where.OR = [
      { product: { nama: { contains: search } } },
      { catatan: { contains: search } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.stockMovement.count({ where }),
    prisma.stockMovement.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        product: {
          select: { id: true, nama: true, satuanDasar: true, stokSaatIni: true },
        },
        user: { select: { id: true, nama: true, username: true } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((mv) => {
        const qtyPerubahan = toNum(mv.qtyPerubahan);
        return {
          id: mv.id,
          product_id: mv.productId,
          nama_barang: mv.product ? mv.product.nama : null,
          satuan_dasar: mv.product ? mv.product.satuanDasar : null,
          stok_saat_ini: mv.product ? toNum(mv.product.stokSaatIni) : null,
          user_id: mv.userId,
          dicatat_oleh: mv.user ? mv.user.nama : null,
          tipe: mv.tipe,
          sumber_mutasi: getMovementLabel(mv.tipe),
          qty_perubahan: qtyPerubahan,
          masuk: qtyPerubahan > 0 ? qtyPerubahan : 0,
          keluar: qtyPerubahan < 0 ? Math.abs(qtyPerubahan) : 0,
          catatan: mv.catatan,
          created_at: mv.createdAt,
        };
      }),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
}

async function createStockOpname(req, res) {
  const parsed = opnameSchema.parse(req.body || {});

  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: parsed.product_id },
    });

    if (!product || !product.isActive) {
      throw new AppError(404, 'Barang tidak ditemukan.');
    }

    const stokSistem = Number(Number(product.stokSaatIni).toFixed(3));
    const stokFisik = parsed.stok_fisik;
    const selisih = Number((stokFisik - stokSistem).toFixed(3));

    const opname = await tx.stockOpname.create({
      data: {
        productId: product.id,
        userId: req.user.id,
        approvedBy: req.user.id,
        stokSistem: toDecStr(stokSistem, 3),
        stokFisik: toDecStr(stokFisik, 3),
        selisih: toDecStr(selisih, 3),
        catatan: parsed.alasan,
      },
    });

    const updatedProduct = await tx.product.update({
      where: { id: product.id },
      data: {
        stokSaatIni: toDecStr(stokFisik, 3),
      },
    });

    await tx.stockMovement.create({
      data: {
        productId: product.id,
        userId: req.user.id,
        tipe: 'OPNAME',
        qtyPerubahan: toDecStr(selisih, 3),
        catatan: parsed.alasan,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'STOCK_OPNAME',
        detail: `Stock Opname "${product.nama}" (#${product.id}): sistem ${stokSistem} ${product.satuanDasar} -> fisik ${stokFisik} ${product.satuanDasar} (selisih: ${selisih > 0 ? `+${selisih}` : selisih} ${product.satuanDasar}). Alasan: ${parsed.alasan}`,
      },
    });

    return {
      id: opname.id,
      product_id: product.id,
      nama_barang: product.nama,
      satuan_dasar: product.satuanDasar,
      stok_sistem: toNum(opname.stokSistem),
      stok_fisik: toNum(opname.stokFisik),
      selisih: toNum(opname.selisih),
      stok_saat_ini: toNum(updatedProduct.stokSaatIni),
      catatan: opname.catatan,
      approved_by: opname.approvedBy,
      created_at: opname.createdAt,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Penyesuaian stok (Stock Opname) berhasil disimpan.',
    data: result,
  });
}

async function listStockOpnames(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const productId = req.query.product_id ? Number(req.query.product_id) : null;

  const where = {};
  if (productId && Number.isInteger(productId) && productId > 0) {
    where.productId = productId;
  }

  const [total, rows] = await Promise.all([
    prisma.stockOpname.count({ where }),
    prisma.stockOpname.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        product: { select: { id: true, nama: true, satuanDasar: true } },
        user: { select: { id: true, nama: true, username: true } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((op) => ({
        id: op.id,
        product_id: op.productId,
        nama_barang: op.product ? op.product.nama : null,
        satuan_dasar: op.product ? op.product.satuanDasar : null,
        stok_sistem: toNum(op.stokSistem),
        stok_fisik: toNum(op.stokFisik),
        selisih: toNum(op.selisih),
        catatan: op.catatan,
        dicatat_oleh: op.user ? op.user.nama : null,
        approved_by: op.approvedBy,
        created_at: op.createdAt,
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

async function createProductReturn(req, res) {
  const parsed = returnSchema.parse(req.body || {});

  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: parsed.product_id },
      include: { units: true },
    });

    if (!product || !product.isActive) {
      throw new AppError(404, 'Barang yang diretur tidak ditemukan.');
    }

    const unitInfo = resolveUnitConversion(product, parsed.nama_satuan);
    const qtyDasar = Number((parsed.qty * unitInfo.nilaiKonversi).toFixed(3));

    let resolvedTx = null;
    if (parsed.transaction_id) {
      resolvedTx = await tx.transaction.findUnique({
        where: { id: parsed.transaction_id },
      });
      if (!resolvedTx) {
        throw new AppError(404, 'Nota transaksi referensi retur tidak ditemukan.');
      }
    } else if (parsed.no_nota) {
      resolvedTx = await tx.transaction.findUnique({
        where: { noNota: parsed.no_nota },
      });
      if (!resolvedTx) {
        throw new AppError(404, `Nomor nota "${parsed.no_nota}" tidak ditemukan.`);
      }
    }

    let resolvedSupplier = null;
    if (parsed.supplier_id) {
      resolvedSupplier = await tx.supplier.findUnique({
        where: { id: parsed.supplier_id },
      });
      if (!resolvedSupplier) {
        throw new AppError(404, 'Pemasok tujuan retur tidak ditemukan.');
      }
    }

    const currentStok = Number(product.stokSaatIni);
    let nextStok;
    let qtyPerubahan;
    let movementType;

    if (parsed.tipe_retur === 'PELANGGAN') {
      nextStok = Number((currentStok + qtyDasar).toFixed(3));
      qtyPerubahan = qtyDasar;
      movementType = 'RETUR_PELANGGAN';
    } else {
      if (currentStok + 1e-9 < qtyDasar) {
        throw new AppError(
          400,
          `Stok "${product.nama}" tidak mencukupi untuk diretur ke pemasok (tersedia: ${currentStok} ${product.satuanDasar}, diretur: ${qtyDasar} ${product.satuanDasar}).`
        );
      }
      nextStok = Number((currentStok - qtyDasar).toFixed(3));
      qtyPerubahan = -qtyDasar;
      movementType = 'RETUR_PEMASOK';
    }

    const createdReturn = await tx.productReturn.create({
      data: {
        tipeRetur: parsed.tipe_retur,
        transactionId: resolvedTx ? resolvedTx.id : null,
        supplierId: resolvedSupplier ? resolvedSupplier.id : null,
        productId: product.id,
        qty: toDecStr(qtyDasar, 3),
        alasan: parsed.alasan,
        penyesuaianUang:
          parsed.penyesuaian_uang !== null
            ? toDecStr(parsed.penyesuaian_uang, 2)
            : null,
        approvedBy: req.user.id,
      },
      include: {
        product: { select: { id: true, nama: true, satuanDasar: true } },
        transaction: { select: { id: true, noNota: true } },
        supplier: { select: { id: true, nama: true } },
        approver: { select: { id: true, nama: true, username: true } },
      },
    });

    const updatedProduct = await tx.product.update({
      where: { id: product.id },
      data: {
        stokSaatIni: toDecStr(nextStok, 3),
      },
    });

    const refCode = formatReturnCode(createdReturn);
    const refExtra =
      resolvedTx?.noNota
        ? ` (Nota: ${resolvedTx.noNota})`
        : resolvedSupplier?.nama
          ? ` (Pemasok: ${resolvedSupplier.nama})`
          : '';

    await tx.stockMovement.create({
      data: {
        productId: product.id,
        userId: req.user.id,
        tipe: movementType,
        qtyPerubahan: toDecStr(qtyPerubahan, 3),
        catatan: `${refCode}${refExtra} — ${parsed.alasan}`,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: movementType,
        detail: `Mencatat ${parsed.tipe_retur === 'PELANGGAN' ? 'retur pelanggan' : 'retur pemasok'} ${refCode}: "${product.nama}" sejumlah ${qtyDasar} ${product.satuanDasar}${refExtra}. Alasan: ${parsed.alasan}`,
      },
    });

    return {
      id: createdReturn.id,
      no_retur: refCode,
      tipe_retur: createdReturn.tipeRetur,
      jenis_retur_label:
        createdReturn.tipeRetur === 'PELANGGAN' ? 'Dari pelanggan' : 'Ke pemasok',
      product_id: createdReturn.productId,
      nama_barang: createdReturn.product.nama,
      satuan_dasar: createdReturn.product.satuanDasar,
      qty: toNum(createdReturn.qty),
      qty_perubahan_stok: qtyPerubahan,
      stok_saat_ini: toNum(updatedProduct.stokSaatIni),
      transaction_id: createdReturn.transactionId,
      no_nota: createdReturn.transaction ? createdReturn.transaction.noNota : null,
      supplier_id: createdReturn.supplierId,
      nama_pemasok: createdReturn.supplier ? createdReturn.supplier.nama : null,
      alasan: createdReturn.alasan,
      penyesuaian_uang: toNum(createdReturn.penyesuaianUang),
      approved_by: createdReturn.approvedBy,
      dicatat_oleh: createdReturn.approver ? createdReturn.approver.nama : null,
      created_at: createdReturn.createdAt,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Data retur barang berhasil disimpan dan stok telah diperbarui.',
    data: result,
  });
}

async function listProductReturns(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const tipe =
    typeof req.query.tipe_retur === 'string'
      ? req.query.tipe_retur.trim().toUpperCase()
      : '';

  const where = {};
  if (tipe === 'PELANGGAN' || tipe === 'PEMASOK') {
    where.tipeRetur = tipe;
  }

  if (
    req.query.month ||
    req.query.year ||
    req.query.start_date ||
    req.query.end_date ||
    req.query.date ||
    req.query.period
  ) {
    const { start, end } = resolvePeriodRange(req.query);
    where.createdAt = { gte: start, lte: end };
  }

  if (search) {
    where.OR = [
      { product: { nama: { contains: search } } },
      { alasan: { contains: search } },
      { transaction: { noNota: { contains: search } } },
      { supplier: { nama: { contains: search } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.productReturn.count({ where }),
    prisma.productReturn.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        product: { select: { id: true, nama: true, satuanDasar: true } },
        transaction: { select: { id: true, noNota: true } },
        supplier: { select: { id: true, nama: true } },
        approver: { select: { id: true, nama: true, username: true } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((ret) => {
        const qty = toNum(ret.qty);
        return {
          id: ret.id,
          no_retur: formatReturnCode(ret),
          tipe_retur: ret.tipeRetur,
          jenis_retur_label:
            ret.tipeRetur === 'PELANGGAN' ? 'Dari pelanggan' : 'Ke pemasok',
          product_id: ret.productId,
          nama_barang: ret.product ? ret.product.nama : null,
          satuan_dasar: ret.product ? ret.product.satuanDasar : null,
          qty,
          qty_perubahan_stok: ret.tipeRetur === 'PELANGGAN' ? qty : -qty,
          transaction_id: ret.transactionId,
          no_nota: ret.transaction ? ret.transaction.noNota : null,
          supplier_id: ret.supplierId,
          nama_pemasok: ret.supplier ? ret.supplier.nama : null,
          alasan: ret.alasan,
          penyesuaian_uang: toNum(ret.penyesuaianUang),
          approved_by: ret.approvedBy,
          dicatat_oleh: ret.approver ? ret.approver.nama : null,
          created_at: ret.createdAt,
        };
      }),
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
  listStockAlerts,
  listStockMovements,
  createStockOpname,
  listStockOpnames,
  createProductReturn,
  listProductReturns,
};
