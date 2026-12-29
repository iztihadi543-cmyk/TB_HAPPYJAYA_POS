const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const {
  normalizeNumericInput,
  parseIdParam,
  toNum,
  toDecStr,
  preprocessJsonArray,
} = require('../lib/validators');
const {
  parseFlexibleDate,
  generateDailyCode,
  resolveUnitConversion,
} = require('../lib/date-code');
const { toUploadUrl } = require('../middlewares/upload.middleware');

const supplierSchema = z.object({
  nama: z
    .string({ message: 'Nama pemasok wajib diisi.' })
    .trim()
    .min(1, 'Nama pemasok wajib diisi.')
    .max(191, 'Nama pemasok maksimal 191 karakter.'),
  no_hp: z.string().nullable().optional(),
  noHp: z.string().nullable().optional(),
  alamat: z.string().nullable().optional(),
});

const poItemInputSchema = z
  .object({
    product_id: z.any().optional(),
    productId: z.any().optional(),
    nama_satuan: z.string().optional(),
    namaSatuan: z.string().optional(),
    satuan: z.string().optional(),
    qty_dipesan: z.any().optional(),
    qtyDipesan: z.any().optional(),
    qty: z.any().optional(),
  })
  .transform((item, ctx) => {
    const rawPid = item.product_id !== undefined ? item.product_id : item.productId;
    const productId = normalizeNumericInput(rawPid);
    if (!Number.isInteger(productId) || productId <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_id'],
        message: 'Barang pada pesanan PO tidak valid.',
      });
      return z.NEVER;
    }

    const rawQty = item.qty_dipesan ?? item.qtyDipesan ?? item.qty;
    const qtyDipesan = normalizeNumericInput(rawQty);
    if (
      qtyDipesan === undefined ||
      qtyDipesan === null ||
      typeof qtyDipesan !== 'number' ||
      Number.isNaN(qtyDipesan) ||
      qtyDipesan <= 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['qty_dipesan'],
        message: 'Jumlah barang yang dipesan pada PO harus lebih dari 0.',
      });
      return z.NEVER;
    }

    const namaSatuan = (item.nama_satuan ?? item.namaSatuan ?? item.satuan ?? '').trim() || null;

    return {
      product_id: productId,
      nama_satuan: namaSatuan,
      qty_dipesan: Number(qtyDipesan.toFixed(3)),
    };
  });

const createPoSchema = z
  .object({
    supplier_id: z.any().optional(),
    supplierId: z.any().optional(),
    supplier_nama: z.string().optional(),
    supplier_no_hp: z.string().optional(),
    supplier_alamat: z.string().optional(),
    tanggal_pesan: z.any().optional(),
    tanggalPesan: z.any().optional(),
    items: z.preprocess(
      preprocessJsonArray,
      z.array(poItemInputSchema, { message: 'Daftar barang PO wajib diisi.' })
    ),
  })
  .transform((data, ctx) => {
    if (!data.items || data.items.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Minimal satu barang harus dimasukkan ke dalam pesanan PO.',
      });
      return z.NEVER;
    }

    const rawSupId = data.supplier_id !== undefined ? data.supplier_id : data.supplierId;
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

    const supplierNama = (data.supplier_nama ?? '').trim() || null;
    if (!supplierId && !supplierNama) {
      ctx.addIssue({
        code: 'custom',
        path: ['supplier_id'],
        message: 'Pemasok wajib dipilih atau diisi.',
      });
      return z.NEVER;
    }

    return {
      supplier_id: supplierId,
      supplier_nama: supplierNama,
      supplier_no_hp: (data.supplier_no_hp ?? '').trim() || null,
      supplier_alamat: (data.supplier_alamat ?? '').trim() || null,
      tanggal_pesan_raw: data.tanggal_pesan ?? data.tanggalPesan ?? null,
      items: data.items,
    };
  });

const receiveItemSchema = z
  .object({
    item_id: z.any().optional(),
    purchase_order_item_id: z.any().optional(),
    id: z.any().optional(),
    product_id: z.any().optional(),
    productId: z.any().optional(),
    qty_diterima: z.any().optional(),
    qtyDiterima: z.any().optional(),
    qty_masuk: z.any().optional(),
    qty: z.any().optional(),
  })
  .transform((item, ctx) => {
    const rawItemId = item.item_id ?? item.purchase_order_item_id ?? item.id;
    let itemId = null;
    if (rawItemId !== undefined && rawItemId !== null && rawItemId !== '') {
      const parsed = normalizeNumericInput(rawItemId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['item_id'],
          message: 'ID rincian item PO tidak valid.',
        });
        return z.NEVER;
      }
      itemId = parsed;
    }

    const rawProdId = item.product_id !== undefined ? item.product_id : item.productId;
    let productId = null;
    if (rawProdId !== undefined && rawProdId !== null && rawProdId !== '') {
      const parsed = normalizeNumericInput(rawProdId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['product_id'],
          message: 'ID barang pada penerimaan PO tidak valid.',
        });
        return z.NEVER;
      }
      productId = parsed;
    }

    if (!itemId && !productId) {
      ctx.addIssue({
        code: 'custom',
        path: ['item_id'],
        message: 'Setiap baris penerimaan PO harus menyertakan item_id atau product_id.',
      });
      return z.NEVER;
    }

    const rawQty = item.qty_diterima ?? item.qtyDiterima ?? item.qty_masuk ?? item.qty;
    const qtyVal = normalizeNumericInput(rawQty);
    if (
      qtyVal === undefined ||
      qtyVal === null ||
      typeof qtyVal !== 'number' ||
      Number.isNaN(qtyVal) ||
      qtyVal < 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['qty_diterima'],
        message: 'Jumlah barang diterima harus berupa angka minimal 0.',
      });
      return z.NEVER;
    }

    return {
      item_id: itemId,
      product_id: productId,
      qty_diterima: Number(qtyVal.toFixed(3)),
    };
  });

const receivePoSchema = z.object({
  mode: z.enum(['incremental', 'cumulative']).optional().default('incremental'),
  items: z.preprocess(
    preprocessJsonArray,
    z.array(receiveItemSchema, { message: 'Daftar jumlah barang diterima wajib diisi.' })
  ),
});

function getPoStatusLabel(status) {
  if (status === 'MENUNGGU') return 'Menunggu barang';
  if (status === 'SEBAGIAN_DITERIMA') return 'Sebagian diterima';
  if (status === 'SELESAI') return 'Diterima';
  return status;
}

function formatPurchaseOrder(po) {
  const items = (po.items || []).map((it) => {
    const dipesan = toNum(it.qtyDipesan);
    const diterima = toNum(it.qtyDiterima);
    const sisa = Math.max(0, Number((dipesan - diterima).toFixed(3)));
    return {
      id: it.id,
      purchase_order_id: it.purchaseOrderId,
      product_id: it.productId,
      nama_barang: it.product ? it.product.nama : undefined,
      satuan_dasar: it.product ? it.product.satuanDasar : undefined,
      nama_satuan: it.namaSatuan,
      qty_dipesan: dipesan,
      qty_diterima: diterima,
      sisa_belum_diterima: sisa,
    };
  });

  const totalQtyDipesan = Number(
    items.reduce((acc, it) => acc + it.qty_dipesan, 0).toFixed(3)
  );
  const totalQtyDiterima = Number(
    items.reduce((acc, it) => acc + it.qty_diterima, 0).toFixed(3)
  );

  return {
    id: po.id,
    no_po: po.noPo,
    tanggal_pesan: po.tanggalPesan,
    status: po.status,
    status_label: getPoStatusLabel(po.status),
    nota_kulakan_url: po.notaKulakanUrl || null,
    supplier_id: po.supplierId,
    supplier: po.supplier
      ? {
          id: po.supplier.id,
          nama: po.supplier.nama,
          no_hp: po.supplier.noHp,
          alamat: po.supplier.alamat,
        }
      : undefined,
    user_id: po.userId,
    dibuat_oleh: po.user ? po.user.nama : undefined,
    jumlah_jenis: items.length,
    total_qty_dipesan: totalQtyDipesan,
    total_qty_diterima: totalQtyDiterima,
    created_at: po.createdAt,
    items,
  };
}

// ==========================================
// SUPPLIERS CRUD
// ==========================================

async function listSuppliers(req, res) {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const where = search
    ? {
        OR: [{ nama: { contains: search } }, { noHp: { contains: search } }],
      }
    : {};

  const suppliers = await prisma.supplier.findMany({
    where,
    orderBy: { nama: 'asc' },
    include: {
      _count: { select: { purchaseOrders: true } },
    },
  });

  res.json({
    success: true,
    data: suppliers.map((s) => ({
      id: s.id,
      nama: s.nama,
      no_hp: s.noHp,
      alamat: s.alamat,
      jumlah_po: s._count.purchaseOrders,
    })),
  });
}

async function getSupplierById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pemasok');
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: {
      _count: { select: { purchaseOrders: true } },
    },
  });

  if (!supplier) {
    throw new AppError(404, 'Data pemasok tidak ditemukan.');
  }

  res.json({
    success: true,
    data: {
      id: supplier.id,
      nama: supplier.nama,
      no_hp: supplier.noHp,
      alamat: supplier.alamat,
      jumlah_po: supplier._count.purchaseOrders,
    },
  });
}

async function createSupplier(req, res) {
  const parsed = supplierSchema.parse(req.body || {});
  const noHp = (parsed.no_hp ?? parsed.noHp ?? '').trim() || null;
  const alamat = (parsed.alamat ?? '').trim() || null;

  const created = await prisma.$transaction(async (tx) => {
    const sup = await tx.supplier.create({
      data: {
        nama: parsed.nama,
        noHp,
        alamat,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TAMBAH_PEMASOK',
        detail: `Menambahkan pemasok "${sup.nama}" (#${sup.id})`,
      },
    });

    return sup;
  });

  res.status(201).json({
    success: true,
    message: 'Pemasok berhasil ditambahkan.',
    data: {
      id: created.id,
      nama: created.nama,
      no_hp: created.noHp,
      alamat: created.alamat,
      jumlah_po: 0,
    },
  });
}

async function updateSupplier(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pemasok');
  const parsed = supplierSchema.parse(req.body || {});
  const existing = await prisma.supplier.findUnique({ where: { id } });

  if (!existing) {
    throw new AppError(404, 'Data pemasok tidak ditemukan.');
  }

  const hasHp = parsed.no_hp !== undefined || parsed.noHp !== undefined;
  const noHp = hasHp
    ? ((parsed.no_hp ?? parsed.noHp ?? '') || '').trim() || null
    : existing.noHp;
  const alamat =
    parsed.alamat !== undefined
      ? (parsed.alamat || '').trim() || null
      : existing.alamat;

  const updated = await prisma.supplier.update({
    where: { id },
    data: {
      nama: parsed.nama,
      noHp,
      alamat,
    },
  });

  res.json({
    success: true,
    message: 'Data pemasok berhasil diperbarui.',
    data: {
      id: updated.id,
      nama: updated.nama,
      no_hp: updated.noHp,
      alamat: updated.alamat,
    },
  });
}

async function deleteSupplier(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pemasok');
  const existing = await prisma.supplier.findUnique({
    where: { id },
    include: {
      _count: { select: { purchaseOrders: true, returns: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'Data pemasok tidak ditemukan.');
  }

  if (existing._count.purchaseOrders > 0 || existing._count.returns > 0) {
    throw new AppError(
      400,
      `Pemasok "${existing.nama}" tidak dapat dihapus karena sudah memiliki riwayat PO atau retur.`
    );
  }

  await prisma.supplier.delete({ where: { id } });
  res.json({
    success: true,
    message: `Pemasok "${existing.nama}" berhasil dihapus.`,
  });
}

// ==========================================
// PURCHASE ORDERS (KULAKAN PO — TANPA HARGA BELI)
// ==========================================

async function listPurchaseOrders(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const statusFilter =
    typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';

  const where = {};
  if (statusFilter && statusFilter !== 'ALL' && statusFilter !== 'SEMUA') {
    if (statusFilter === 'MENUNGGU_BARANG') {
      where.status = { in: ['MENUNGGU', 'SEBAGIAN_DITERIMA'] };
    } else if (statusFilter === 'DITERIMA') {
      where.status = 'SELESAI';
    } else if (['MENUNGGU', 'SEBAGIAN_DITERIMA', 'SELESAI'].includes(statusFilter)) {
      where.status = statusFilter;
    }
  }

  if (search) {
    where.OR = [
      { noPo: { contains: search } },
      { supplier: { nama: { contains: search } } },
    ];
  }

  const [total, rows, groupedStatus] = await Promise.all([
    prisma.purchaseOrder.count({ where }),
    prisma.purchaseOrder.findMany({
      where,
      orderBy: { tanggalPesan: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        supplier: true,
        user: { select: { id: true, nama: true, username: true } },
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
      },
    }),
    prisma.purchaseOrder.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
  ]);

  let menunggu = 0;
  let sebagianDiterima = 0;
  let selesai = 0;
  for (const g of groupedStatus) {
    if (g.status === 'MENUNGGU') menunggu = g._count._all;
    else if (g.status === 'SEBAGIAN_DITERIMA') sebagianDiterima = g._count._all;
    else if (g.status === 'SELESAI') selesai = g._count._all;
  }

  res.json({
    success: true,
    data: {
      items: rows.map(formatPurchaseOrder),
      summary: {
        menunggu,
        sebagian_diterima: sebagianDiterima,
        menunggu_barang: menunggu + sebagianDiterima,
        selesai,
        total_po: menunggu + sebagianDiterima + selesai,
      },
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
}

async function getPurchaseOrderById(req, res) {
  const id = parseIdParam(req.params.id, 'ID PO');
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: true,
      user: { select: { id: true, nama: true, username: true } },
      items: {
        include: {
          product: {
            select: { id: true, nama: true, satuanDasar: true, units: true },
          },
        },
      },
    },
  });

  if (!po) {
    throw new AppError(404, 'Data pesanan pembelian (PO) tidak ditemukan.');
  }

  res.json({
    success: true,
    data: formatPurchaseOrder(po),
  });
}

async function resolveOrCreateSupplier(tx, parsed) {
  if (parsed.supplier_id) {
    const sup = await tx.supplier.findUnique({ where: { id: parsed.supplier_id } });
    if (!sup) {
      throw new AppError(404, 'Pemasok yang dipilih tidak ditemukan.');
    }
    return sup;
  }

  const existingByName = await tx.supplier.findFirst({
    where: { nama: parsed.supplier_nama },
  });
  if (existingByName) return existingByName;

  return tx.supplier.create({
    data: {
      nama: parsed.supplier_nama,
      noHp: parsed.supplier_no_hp,
      alamat: parsed.supplier_alamat,
    },
  });
}

async function validateAndPreparePoItems(tx, rawItems) {
  const uniqueProductIds = [...new Set(rawItems.map((i) => i.product_id))];
  const products = await tx.product.findMany({
    where: { id: { in: uniqueProductIds }, isActive: true },
    include: { units: true },
  });

  const productMap = new Map(products.map((p) => [p.id, p]));
  for (const pid of uniqueProductIds) {
    if (!productMap.has(pid)) {
      throw new AppError(404, `Barang dengan ID #${pid} tidak ditemukan atau tidak aktif.`);
    }
  }

  return rawItems.map((item) => {
    const product = productMap.get(item.product_id);
    const unitInfo = resolveUnitConversion(product, item.nama_satuan);
    return {
      productId: product.id,
      namaSatuan: unitInfo.namaSatuan,
      qtyDipesan: toDecStr(item.qty_dipesan, 3),
      qtyDiterima: '0.000',
    };
  });
}

async function createPurchaseOrder(req, res) {
  const parsed = createPoSchema.parse(req.body || {});
  const tanggalPesan = parsed.tanggal_pesan_raw
    ? parseFlexibleDate(parsed.tanggal_pesan_raw, 'Tanggal PO')
    : new Date();

  const createdPo = await prisma.$transaction(async (tx) => {
    const supplier = await resolveOrCreateSupplier(tx, parsed);
    const preparedItems = await validateAndPreparePoItems(tx, parsed.items);
    const noPo = await generateDailyCode(tx, {
      model: 'purchaseOrder',
      field: 'noPo',
      prefix: 'PO',
      date: tanggalPesan,
    });

    const po = await tx.purchaseOrder.create({
      data: {
        supplierId: supplier.id,
        userId: req.user.id,
        noPo,
        tanggalPesan,
        status: 'MENUNGGU',
        items: {
          create: preparedItems,
        },
      },
      include: {
        supplier: true,
        user: { select: { id: true, nama: true, username: true } },
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'BUAT_PO',
        detail: `Membuat PO ${po.noPo} ke pemasok "${supplier.nama}" (${preparedItems.length} jenis barang)`,
      },
    });

    return po;
  });

  res.status(201).json({
    success: true,
    message: `Pesanan pembelian ${createdPo.noPo} berhasil dibuat.`,
    data: formatPurchaseOrder(createdPo),
  });
}

async function updatePurchaseOrder(req, res) {
  const id = parseIdParam(req.params.id, 'ID PO');
  const parsed = createPoSchema.parse(req.body || {});

  const updatedPo = await prisma.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing) {
      throw new AppError(404, 'Data pesanan pembelian (PO) tidak ditemukan.');
    }

    const alreadyReceivedAny = existing.items.some((it) => Number(it.qtyDiterima) > 0);
    if (existing.status !== 'MENUNGGU' || alreadyReceivedAny) {
      throw new AppError(
        400,
        'Pesanan PO yang sudah menerima barang tidak dapat diubah daftar pesanannya.'
      );
    }

    const supplier = await resolveOrCreateSupplier(tx, parsed);
    const preparedItems = await validateAndPreparePoItems(tx, parsed.items);

    await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: id } });

    const po = await tx.purchaseOrder.update({
      where: { id },
      data: {
        supplierId: supplier.id,
        ...(parsed.tanggal_pesan_raw
          ? { tanggalPesan: parseFlexibleDate(parsed.tanggal_pesan_raw, 'Tanggal PO') }
          : {}),
        items: {
          create: preparedItems,
        },
      },
      include: {
        supplier: true,
        user: { select: { id: true, nama: true, username: true } },
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UBAH_PO',
        detail: `Memperbarui pesanan PO ${po.noPo} (${preparedItems.length} jenis barang)`,
      },
    });

    return po;
  });

  res.json({
    success: true,
    message: 'Pesanan pembelian (PO) berhasil diperbarui.',
    data: formatPurchaseOrder(updatedPo),
  });
}

async function receivePurchaseOrder(req, res) {
  const id = parseIdParam(req.params.id, 'ID PO');
  const parsed = receivePoSchema.parse(req.body || {});
  const uploadedNotaUrl = req.file ? toUploadUrl('po', req.file.filename) : null;

  const receivedPo = await prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        items: {
          include: {
            product: {
              include: { units: true },
            },
          },
        },
      },
    });

    if (!po) {
      throw new AppError(404, 'Data pesanan pembelian (PO) tidak ditemukan.');
    }

    if (po.status === 'SELESAI') {
      throw new AppError(400, `Pesanan ${po.noPo} sudah diterima lengkap (SELESAI).`);
    }

    if (!parsed.items || parsed.items.length === 0) {
      throw new AppError(400, 'Masukkan jumlah barang yang diterima.');
    }

    let totalDeltaAccepted = 0;

    for (const incoming of parsed.items) {
      const matchedPoItem = incoming.item_id
        ? po.items.find((it) => it.id === incoming.item_id)
        : po.items.find((it) => it.productId === incoming.product_id);

      if (!matchedPoItem) {
        throw new AppError(
          400,
          `Item barang tidak ditemukan di dalam pesanan ${po.noPo}.`
        );
      }

      const oldReceived = Number(matchedPoItem.qtyDiterima);
      const delta =
        parsed.mode === 'cumulative'
          ? Number((incoming.qty_diterima - oldReceived).toFixed(3))
          : incoming.qty_diterima;

      if (delta < 0) {
        throw new AppError(
          400,
          `Jumlah diterima untuk "${matchedPoItem.product.nama}" tidak boleh lebih kecil dari jumlah yang sudah diterima sebelumnya (${oldReceived}).`
        );
      }

      if (delta === 0) continue;

      totalDeltaAccepted = Number((totalDeltaAccepted + delta).toFixed(3));
      const newCumulativeReceived = Number((oldReceived + delta).toFixed(3));

      const unitInfo = resolveUnitConversion(
        matchedPoItem.product,
        matchedPoItem.namaSatuan
      );
      const deltaBase = Number((delta * unitInfo.nilaiKonversi).toFixed(3));

      // 1. Update qty_diterima di purchase_order_items
      await tx.purchaseOrderItem.update({
        where: { id: matchedPoItem.id },
        data: {
          qtyDiterima: toDecStr(newCumulativeReceived, 3),
        },
      });

      // 2. Tambah stok_saat_ini di products secara atomik
      const freshProduct = await tx.product.findUnique({
        where: { id: matchedPoItem.productId },
      });
      const updatedStock = Number(
        (Number(freshProduct.stokSaatIni) + deltaBase).toFixed(3)
      );

      await tx.product.update({
        where: { id: matchedPoItem.productId },
        data: {
          stokSaatIni: toDecStr(updatedStock, 3),
        },
      });

      // 3. Catat kartu stok ke stock_movements (MASUK_KULAKAN)
      await tx.stockMovement.create({
        data: {
          productId: matchedPoItem.productId,
          userId: req.user.id,
          tipe: 'MASUK_KULAKAN',
          qtyPerubahan: toDecStr(deltaBase, 3),
          catatan: `Penerimaan PO ${po.noPo} (${delta} ${matchedPoItem.namaSatuan})`,
        },
      });
    }

    if (totalDeltaAccepted <= 0) {
      throw new AppError(
        400,
        'Minimal satu barang harus memiliki jumlah diterima lebih dari 0.'
      );
    }

    // 4. Evaluasi apakah seluruh item PO sudah diterima lengkap
    const refreshedItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId: po.id },
    });

    const isAllCompleted = refreshedItems.every(
      (it) => Number(it.qtyDiterima) + 1e-9 >= Number(it.qtyDipesan)
    );
    const nextStatus = isAllCompleted ? 'SELESAI' : 'SEBAGIAN_DITERIMA';

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: nextStatus,
        ...(uploadedNotaUrl ? { notaKulakanUrl: uploadedNotaUrl } : {}),
      },
      include: {
        supplier: true,
        user: { select: { id: true, nama: true, username: true } },
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TERIMA_BARANG_PO',
        detail: `Penerimaan barang PO ${po.noPo} (${po.supplier.nama}). Status kini: ${nextStatus}`,
      },
    });

    return updatedPo;
  });

  res.json({
    success: true,
    message:
      receivedPo.status === 'SELESAI'
        ? `Seluruh barang PO ${receivedPo.noPo} telah diterima lengkap dan stok diperbarui.`
        : `Penerimaan sebagian barang PO ${receivedPo.noPo} berhasil disimpan dan stok diperbarui.`,
    data: formatPurchaseOrder(receivedPo),
  });
}

module.exports = {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
};
