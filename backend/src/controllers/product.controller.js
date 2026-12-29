const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const {
  normalizeNumericInput,
  normalizeNullableNumericInput,
  parseIdParam,
  toNum,
  toDecStr,
  preprocessJsonArray,
  formatLocalDate,
} = require('../lib/validators');
const { toUploadUrl, removeUploadedFile } = require('../middlewares/upload.middleware');

function parseRequiredDecimal(raw, fieldPath, fieldLabel, ctx, { min = 0 } = {}) {
  const parsed = normalizeNumericInput(raw);
  if (parsed === undefined || parsed === null || typeof parsed !== 'number' || Number.isNaN(parsed)) {
    ctx.addIssue({
      code: 'custom',
      path: [fieldPath],
      message: `${fieldLabel} wajib diisi berupa angka yang valid.`,
    });
    return null;
  }
  if (parsed < min) {
    ctx.addIssue({
      code: 'custom',
      path: [fieldPath],
      message: `${fieldLabel} tidak boleh kurang dari ${min}.`,
    });
    return null;
  }
  return parsed;
}

function parseOptionalDecimal(raw, fieldPath, fieldLabel, ctx, { min = 0, defaultValue } = {}) {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    return defaultValue;
  }
  const parsed = normalizeNumericInput(raw);
  if (typeof parsed !== 'number' || Number.isNaN(parsed)) {
    ctx.addIssue({
      code: 'custom',
      path: [fieldPath],
      message: `${fieldLabel} harus berupa angka yang valid.`,
    });
    return null;
  }
  if (parsed < min) {
    ctx.addIssue({
      code: 'custom',
      path: [fieldPath],
      message: `${fieldLabel} tidak boleh kurang dari ${min}.`,
    });
    return null;
  }
  return parsed;
}

function parseNullableMinQty(raw, ctx) {
  const parsed = normalizeNullableNumericInput(raw);
  if (parsed === null || parsed === undefined) return null;
  if (typeof parsed !== 'number' || Number.isNaN(parsed)) {
    ctx.addIssue({
      code: 'custom',
      path: ['min_qty_reseller'],
      message: 'Minimal pembelian reseller harus berupa angka yang valid.',
    });
    return null;
  }
  if (parsed <= 0) {
    return null;
  }
  return Number(parsed.toFixed(3));
}

const unitItemSchema = z
  .object({
    nama_satuan: z.string().optional(),
    namaSatuan: z.string().optional(),
    nilai_konversi: z.any().optional(),
    nilaiKonversi: z.any().optional(),
    harga_eceran_satuan: z.any().optional(),
    hargaEceranSatuan: z.any().optional(),
    harga_reseller_satuan: z.any().optional(),
    hargaResellerSatuan: z.any().optional(),
  })
  .transform((u, ctx) => {
    const namaSatuan = (u.nama_satuan ?? u.namaSatuan ?? '').trim();
    if (!namaSatuan) {
      ctx.addIssue({
        code: 'custom',
        path: ['nama_satuan'],
        message: 'Nama satuan konversi wajib diisi.',
      });
      return z.NEVER;
    }

    const rawKonversi = u.nilai_konversi !== undefined ? u.nilai_konversi : u.nilaiKonversi;
    const nilaiKonversi = normalizeNumericInput(rawKonversi);
    if (
      nilaiKonversi === undefined ||
      nilaiKonversi === null ||
      typeof nilaiKonversi !== 'number' ||
      Number.isNaN(nilaiKonversi) ||
      nilaiKonversi <= 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['nilai_konversi'],
        message: `Nilai konversi untuk satuan "${namaSatuan}" harus lebih besar dari 0.`,
      });
      return z.NEVER;
    }

    const rawHargaEceran =
      u.harga_eceran_satuan !== undefined ? u.harga_eceran_satuan : u.hargaEceranSatuan;
    const hargaEceranSatuan = normalizeNullableNumericInput(rawHargaEceran);
    if (
      hargaEceranSatuan !== null &&
      (typeof hargaEceranSatuan !== 'number' ||
        Number.isNaN(hargaEceranSatuan) ||
        hargaEceranSatuan < 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['harga_eceran_satuan'],
        message: `Harga eceran satuan "${namaSatuan}" tidak valid.`,
      });
      return z.NEVER;
    }

    const rawHargaReseller =
      u.harga_reseller_satuan !== undefined ? u.harga_reseller_satuan : u.hargaResellerSatuan;
    const hargaResellerSatuan = normalizeNullableNumericInput(rawHargaReseller);
    if (
      hargaResellerSatuan !== null &&
      (typeof hargaResellerSatuan !== 'number' ||
        Number.isNaN(hargaResellerSatuan) ||
        hargaResellerSatuan < 0)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['harga_reseller_satuan'],
        message: `Harga reseller satuan "${namaSatuan}" tidak valid.`,
      });
      return z.NEVER;
    }

    return {
      nama_satuan: namaSatuan,
      nilai_konversi: Number(nilaiKonversi.toFixed(3)),
      harga_eceran_satuan:
        hargaEceranSatuan !== null ? Number(hargaEceranSatuan.toFixed(2)) : null,
      harga_reseller_satuan:
        hargaResellerSatuan !== null ? Number(hargaResellerSatuan.toFixed(2)) : null,
    };
  });

const unitsArraySchema = z.preprocess(
  preprocessJsonArray,
  z.array(unitItemSchema, { message: 'Daftar konversi satuan harus berupa array.' }).optional()
);

function validateUniqueUnits(units, satuanDasar) {
  if (!units || units.length === 0) return;
  const baseLower = satuanDasar.trim().toLowerCase();
  const seen = new Set();
  for (const u of units) {
    const lower = u.nama_satuan.toLowerCase();
    if (lower === baseLower) {
      throw new AppError(
        400,
        `Satuan konversi "${u.nama_satuan}" tidak boleh sama dengan satuan dasar "${satuanDasar}".`
      );
    }
    if (seen.has(lower)) {
      throw new AppError(400, `Satuan konversi "${u.nama_satuan}" tidak boleh duplikat.`);
    }
    seen.add(lower);
  }
}

const createProductSchema = z
  .object({
    nama: z.string({ message: 'Nama barang wajib diisi.' }).trim().min(1, 'Nama barang wajib diisi.'),
    category_id: z.any().optional(),
    categoryId: z.any().optional(),
    merek: z.string().nullable().optional(),
    lokasi_rak: z.string().nullable().optional(),
    lokasiRak: z.string().nullable().optional(),
    satuan_dasar: z.string().optional(),
    satuanDasar: z.string().optional(),
    satuan: z.string().optional(),
    stok_saat_ini: z.any().optional(),
    stokSaatIni: z.any().optional(),
    stok_awal: z.any().optional(),
    stokAwal: z.any().optional(),
    stok_minimum: z.any().optional(),
    stokMinimum: z.any().optional(),
    harga_eceran: z.any().optional(),
    hargaEceran: z.any().optional(),
    harga_reseller: z.any().optional(),
    hargaReseller: z.any().optional(),
    min_qty_reseller: z.any().optional(),
    minQtyReseller: z.any().optional(),
    product_units: unitsArraySchema,
    units: unitsArraySchema,
  })
  .transform((data, ctx) => {
    const rawCat = data.category_id !== undefined ? data.category_id : data.categoryId;
    const catNum = normalizeNumericInput(rawCat);
    if (!Number.isInteger(catNum) || catNum <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['category_id'],
        message: 'Kategori barang wajib dipilih.',
      });
    }

    const satuanDasar = (data.satuan_dasar ?? data.satuanDasar ?? data.satuan ?? '').trim();
    if (!satuanDasar) {
      ctx.addIssue({
        code: 'custom',
        path: ['satuan_dasar'],
        message: 'Satuan dasar barang wajib diisi.',
      });
    }

    const rawStokAwal =
      data.stok_saat_ini ?? data.stokSaatIni ?? data.stok_awal ?? data.stokAwal;
    const stokAwal = parseOptionalDecimal(rawStokAwal, 'stok_saat_ini', 'Stok awal', ctx, {
      min: 0,
      defaultValue: 0,
    });

    const rawStokMin = data.stok_minimum ?? data.stokMinimum;
    const stokMinimum = parseOptionalDecimal(rawStokMin, 'stok_minimum', 'Stok minimum', ctx, {
      min: 0,
      defaultValue: 0,
    });

    const rawHargaEceran =
      data.harga_eceran !== undefined ? data.harga_eceran : data.hargaEceran;
    const hargaEceran = parseRequiredDecimal(
      rawHargaEceran,
      'harga_eceran',
      'Harga eceran',
      ctx,
      { min: 0 }
    );

    const rawHargaReseller =
      data.harga_reseller !== undefined ? data.harga_reseller : data.hargaReseller;
    const hargaReseller = parseOptionalDecimal(
      rawHargaReseller,
      'harga_reseller',
      'Harga reseller',
      ctx,
      {
        min: 0,
        defaultValue: hargaEceran ?? 0,
      }
    );

    const rawMinQty =
      data.min_qty_reseller !== undefined ? data.min_qty_reseller : data.minQtyReseller;
    const minQtyReseller = parseNullableMinQty(rawMinQty, ctx);

    if (
      !Number.isInteger(catNum) ||
      catNum <= 0 ||
      !satuanDasar ||
      stokAwal === null ||
      stokMinimum === null ||
      hargaEceran === null ||
      hargaReseller === null
    ) {
      return z.NEVER;
    }

    const merek = typeof data.merek === 'string' && data.merek.trim() ? data.merek.trim() : null;
    const rawLokasi = data.lokasi_rak ?? data.lokasiRak ?? null;
    const lokasiRak =
      typeof rawLokasi === 'string' && rawLokasi.trim() ? rawLokasi.trim() : null;
    const productUnits = data.product_units ?? data.units ?? [];

    return {
      nama: data.nama,
      category_id: catNum,
      merek,
      lokasi_rak: lokasiRak,
      satuan_dasar: satuanDasar,
      stok_saat_ini: Number(stokAwal.toFixed(3)),
      stok_minimum: Number(stokMinimum.toFixed(3)),
      harga_eceran: Number(hargaEceran.toFixed(2)),
      harga_reseller: Number(hargaReseller.toFixed(2)),
      min_qty_reseller: minQtyReseller,
      product_units: productUnits,
    };
  });

const updateProductSchema = z
  .object({
    nama: z.string().trim().min(1, 'Nama barang tidak boleh kosong.').optional(),
    category_id: z.any().optional(),
    categoryId: z.any().optional(),
    merek: z.string().nullable().optional(),
    lokasi_rak: z.string().nullable().optional(),
    lokasiRak: z.string().nullable().optional(),
    satuan_dasar: z.string().optional(),
    satuanDasar: z.string().optional(),
    satuan: z.string().optional(),
    stok_saat_ini: z.any().optional(),
    stokSaatIni: z.any().optional(),
    stok_minimum: z.any().optional(),
    stokMinimum: z.any().optional(),
    harga_eceran: z.any().optional(),
    hargaEceran: z.any().optional(),
    harga_reseller: z.any().optional(),
    hargaReseller: z.any().optional(),
    min_qty_reseller: z.any().optional(),
    minQtyReseller: z.any().optional(),
    remove_foto: z.any().optional(),
    product_units: unitsArraySchema,
    units: unitsArraySchema,
  })
  .transform((data, ctx) => {
    const out = {};

    if (data.nama !== undefined) {
      out.nama = data.nama;
    }

    const rawCat = data.category_id !== undefined ? data.category_id : data.categoryId;
    if (rawCat !== undefined && rawCat !== '') {
      const catNum = normalizeNumericInput(rawCat);
      if (!Number.isInteger(catNum) || catNum <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['category_id'],
          message: 'Kategori barang tidak valid.',
        });
        return z.NEVER;
      }
      out.category_id = catNum;
    }

    if (data.merek !== undefined) {
      out.merek = typeof data.merek === 'string' && data.merek.trim() ? data.merek.trim() : null;
    }

    const hasLokasi = data.lokasi_rak !== undefined || data.lokasiRak !== undefined;
    if (hasLokasi) {
      const rawLokasi = data.lokasi_rak !== undefined ? data.lokasi_rak : data.lokasiRak;
      out.lokasi_rak =
        typeof rawLokasi === 'string' && rawLokasi.trim() ? rawLokasi.trim() : null;
    }

    const rawSatuan = data.satuan_dasar ?? data.satuanDasar ?? data.satuan;
    if (rawSatuan !== undefined) {
      const trimmed = rawSatuan.trim();
      if (!trimmed) {
        ctx.addIssue({
          code: 'custom',
          path: ['satuan_dasar'],
          message: 'Satuan dasar tidak boleh kosong.',
        });
        return z.NEVER;
      }
      out.satuan_dasar = trimmed;
    }

    const rawStok = data.stok_saat_ini !== undefined ? data.stok_saat_ini : data.stokSaatIni;
    if (rawStok !== undefined && rawStok !== '') {
      const parsedStok = parseRequiredDecimal(
        rawStok,
        'stok_saat_ini',
        'Stok saat ini',
        ctx,
        { min: 0 }
      );
      if (parsedStok === null) return z.NEVER;
      out.stok_saat_ini = Number(parsedStok.toFixed(3));
    }

    const rawStokMin = data.stok_minimum !== undefined ? data.stok_minimum : data.stokMinimum;
    if (rawStokMin !== undefined && rawStokMin !== '') {
      const parsedMin = parseRequiredDecimal(
        rawStokMin,
        'stok_minimum',
        'Stok minimum',
        ctx,
        { min: 0 }
      );
      if (parsedMin === null) return z.NEVER;
      out.stok_minimum = Number(parsedMin.toFixed(3));
    }

    const rawEceran = data.harga_eceran !== undefined ? data.harga_eceran : data.hargaEceran;
    if (rawEceran !== undefined && rawEceran !== '') {
      const parsedEceran = parseRequiredDecimal(
        rawEceran,
        'harga_eceran',
        'Harga eceran',
        ctx,
        { min: 0 }
      );
      if (parsedEceran === null) return z.NEVER;
      out.harga_eceran = Number(parsedEceran.toFixed(2));
    }

    const rawReseller =
      data.harga_reseller !== undefined ? data.harga_reseller : data.hargaReseller;
    if (rawReseller !== undefined && rawReseller !== '') {
      const parsedReseller = parseRequiredDecimal(
        rawReseller,
        'harga_reseller',
        'Harga reseller',
        ctx,
        { min: 0 }
      );
      if (parsedReseller === null) return z.NEVER;
      out.harga_reseller = Number(parsedReseller.toFixed(2));
    }

    const hasMinQty = data.min_qty_reseller !== undefined || data.minQtyReseller !== undefined;
    if (hasMinQty) {
      const rawMinQty =
        data.min_qty_reseller !== undefined ? data.min_qty_reseller : data.minQtyReseller;
      const parsedMinQty = parseNullableMinQty(rawMinQty, ctx);
      out.min_qty_reseller = parsedMinQty;
    }

    if (data.product_units !== undefined || data.units !== undefined) {
      out.product_units = data.product_units ?? data.units ?? [];
    }

    if (data.remove_foto === true || data.remove_foto === 'true' || data.remove_foto === '1') {
      out.remove_foto = true;
    }

    return out;
  });

const replaceUnitsBodySchema = z
  .object({
    product_units: unitsArraySchema,
    units: unitsArraySchema,
  })
  .transform((data) => ({
    product_units: data.product_units ?? data.units ?? [],
  }));

function computeStockStatus(stokSaatIni, stokMinimum) {
  const stok = Number(stokSaatIni);
  const min = Number(stokMinimum);
  if (stok <= 0) return 'HABIS';
  if (stok <= min) return 'HAMPIR_HABIS';
  return 'AMAN';
}

function formatProduct(product) {
  const stok = toNum(product.stokSaatIni);
  const stokMin = toNum(product.stokMinimum);
  const statusStok = computeStockStatus(stok, stokMin);

  return {
    id: product.id,
    category_id: product.categoryId,
    kategori_nama: product.category ? product.category.nama : undefined,
    category: product.category
      ? {
          id: product.category.id,
          nama: product.category.nama,
        }
      : undefined,
    nama: product.nama,
    merek: product.merek,
    lokasi_rak: product.lokasiRak,
    satuan_dasar: product.satuanDasar,
    stok_saat_ini: stok,
    stok_minimum: stokMin,
    status_stok: statusStok,
    harga_eceran: toNum(product.hargaEceran),
    harga_reseller: toNum(product.hargaReseller),
    min_qty_reseller: toNum(product.minQtyReseller),
    foto_url: product.foto_url || null,
    is_active: product.isActive,
    created_at: product.createdAt,
    updated_at: product.updatedAt,
    ...(product.units
      ? {
          product_units: product.units.map((u) => ({
            id: u.id,
            product_id: u.productId,
            nama_satuan: u.namaSatuan,
            nilai_konversi: toNum(u.nilaiKonversi),
            harga_eceran_satuan: toNum(u.hargaEceranSatuan),
            harga_reseller_satuan: toNum(u.hargaResellerSatuan),
          })),
        }
      : {}),
    ...(product.priceHistories
      ? {
          price_histories: product.priceHistories.map((ph) => ({
            id: ph.id,
            product_id: ph.productId,
            user_id: ph.userId,
            dicatat_oleh: ph.user ? ph.user.nama : undefined,
            user: ph.user
              ? {
                  id: ph.user.id,
                  nama: ph.user.nama,
                  username: ph.user.username,
                }
              : undefined,
            tipe_harga: ph.tipeHarga,
            harga_lama: toNum(ph.hargaLama),
            harga_baru: toNum(ph.hargaBaru),
            created_at: ph.createdAt,
          })),
        }
      : {}),
  };
}

/**
 * Bangun klausa Prisma `where` untuk filter aktif (`search`, `category_id`, `low_stock`, `status_stok`).
 */
async function buildProductFilterWhere(query) {
  const includeInactive =
    query.include_inactive === 'true' || query.include_inactive === '1';
  const where = includeInactive ? {} : { isActive: true };

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    where.OR = [
      { nama: { contains: search } },
      { merek: { contains: search } },
      { lokasiRak: { contains: search } },
    ];
  }

  if (query.category_id !== undefined && query.category_id !== '' && query.category_id !== 'ALL') {
    const categoryId = Number(query.category_id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError(400, 'Filter category_id tidak valid.');
    }
    where.categoryId = categoryId;
  }

  const isLowStock = query.low_stock === 'true' || query.low_stock === '1';
  const statusStok =
    typeof query.status_stok === 'string' ? query.status_stok.trim().toUpperCase() : '';

  if (isLowStock || (statusStok && statusStok !== 'ALL' && statusStok !== 'SEMUA')) {
    let matchingRows;
    if (isLowStock) {
      matchingRows = await prisma.$queryRaw`
        SELECT id FROM products
        WHERE (${includeInactive} = 1 OR is_active = 1)
          AND stok_saat_ini <= stok_minimum
      `;
    } else if (statusStok === 'HABIS') {
      matchingRows = await prisma.$queryRaw`
        SELECT id FROM products
        WHERE (${includeInactive} = 1 OR is_active = 1)
          AND stok_saat_ini <= 0
      `;
    } else if (statusStok === 'HAMPIR_HABIS') {
      matchingRows = await prisma.$queryRaw`
        SELECT id FROM products
        WHERE (${includeInactive} = 1 OR is_active = 1)
          AND stok_saat_ini > 0
          AND stok_saat_ini <= stok_minimum
      `;
    } else if (statusStok === 'AMAN') {
      matchingRows = await prisma.$queryRaw`
        SELECT id FROM products
        WHERE (${includeInactive} = 1 OR is_active = 1)
          AND stok_saat_ini > 0
          AND stok_saat_ini > stok_minimum
      `;
    }

    if (matchingRows) {
      const ids = matchingRows.map((r) => Number(r.id));
      where.id = { in: ids.length > 0 ? ids : [-1] };
    }
  }

  return where;
}

async function listProducts(req, res) {
  const where = await buildProductFilterWhere(req.query || {});
  const fetchAll = req.query.all === 'true' || req.query.all === '1';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = fetchAll
    ? undefined
    : Math.min(200, Math.max(1, Number(req.query.limit) || 20));
  const skip = fetchAll ? undefined : (page - 1) * limit;

  const [total, products, summaryRows, totalKategori] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { nama: 'asc' },
      ...(skip !== undefined ? { skip } : {}),
      ...(limit !== undefined ? { take: limit } : {}),
      include: {
        category: true,
        units: { orderBy: { id: 'asc' } },
      },
    }),
    prisma.$queryRaw`
      SELECT
        COUNT(*) AS total_barang,
        COALESCE(SUM(CASE WHEN stok_saat_ini <= 0 THEN 1 ELSE 0 END), 0) AS stok_habis,
        COALESCE(SUM(CASE WHEN stok_saat_ini > 0 AND stok_saat_ini <= stok_minimum THEN 1 ELSE 0 END), 0) AS hampir_habis
      FROM products
      WHERE is_active = 1
    `,
    prisma.category.count(),
  ]);

  const rawSummary = summaryRows[0] || {
    total_barang: 0,
    stok_habis: 0,
    hampir_habis: 0,
  };

  res.json({
    success: true,
    data: {
      items: products.map(formatProduct),
      summary: {
        total_barang: Number(rawSummary.total_barang || 0),
        hampir_habis: Number(rawSummary.hampir_habis || 0),
        stok_habis: Number(rawSummary.stok_habis || 0),
        total_kategori: totalKategori,
      },
      pagination: {
        page: fetchAll ? 1 : page,
        limit: fetchAll ? total : limit,
        total,
        total_pages: fetchAll ? 1 : Math.max(1, Math.ceil(total / limit)),
      },
    },
  });
}

async function getProductById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Barang');
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: true,
      units: { orderBy: { id: 'asc' } },
      priceHistories: {
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, nama: true, username: true } },
        },
      },
    },
  });

  if (!product || !product.isActive) {
    throw new AppError(404, 'Data barang tidak ditemukan.');
  }

  res.json({
    success: true,
    data: formatProduct(product),
  });
}

async function handleCreateProduct(req, res, { isQuickAdd = false } = {}) {
  const parsed = createProductSchema.parse(req.body || {});
  validateUniqueUnits(parsed.product_units, parsed.satuan_dasar);

  const category = await prisma.category.findUnique({
    where: { id: parsed.category_id },
  });
  if (!category) {
    throw new AppError(404, 'Kategori barang yang dipilih tidak ditemukan.');
  }

  const fotoUrl = req.file ? toUploadUrl('products', req.file.filename) : null;

  const createdProduct = await prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        categoryId: parsed.category_id,
        nama: parsed.nama,
        merek: parsed.merek,
        lokasiRak: parsed.lokasi_rak,
        satuanDasar: parsed.satuan_dasar,
        stokSaatIni: toDecStr(parsed.stok_saat_ini, 3),
        stokMinimum: toDecStr(parsed.stok_minimum, 3),
        hargaEceran: toDecStr(parsed.harga_eceran, 2),
        hargaReseller: toDecStr(parsed.harga_reseller, 2),
        minQtyReseller:
          parsed.min_qty_reseller !== null ? toDecStr(parsed.min_qty_reseller, 3) : null,
        foto_url: fotoUrl,
        isActive: true,
        ...(parsed.product_units.length > 0
          ? {
              units: {
                create: parsed.product_units.map((u) => ({
                  namaSatuan: u.nama_satuan,
                  nilaiKonversi: toDecStr(u.nilai_konversi, 3),
                  hargaEceranSatuan:
                    u.harga_eceran_satuan !== null
                      ? toDecStr(u.harga_eceran_satuan, 2)
                      : null,
                  hargaResellerSatuan:
                    u.harga_reseller_satuan !== null
                      ? toDecStr(u.harga_reseller_satuan, 2)
                      : null,
                })),
              },
            }
          : {}),
      },
      include: {
        category: true,
        units: { orderBy: { id: 'asc' } },
      },
    });

    if (parsed.stok_saat_ini > 0) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          userId: req.user.id,
          tipe: 'OPNAME',
          qtyPerubahan: toDecStr(parsed.stok_saat_ini, 3),
          catatan: isQuickAdd
            ? 'Stok awal tambah barang cepat (POS)'
            : 'Stok awal tambah barang baru',
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: isQuickAdd ? 'TAMBAH_PRODUK_CEPAT' : 'TAMBAH_PRODUK',
        detail: `Menambahkan barang "${product.nama}" (#${product.id}), stok awal: ${parsed.stok_saat_ini} ${product.satuanDasar}`,
      },
    });

    return product;
  });

  res.status(201).json({
    success: true,
    message: isQuickAdd
      ? 'Barang baru berhasil ditambahkan dari kasir.'
      : 'Barang baru berhasil ditambahkan.',
    data: formatProduct(createdProduct),
  });
}

async function createProduct(req, res) {
  return handleCreateProduct(req, res, { isQuickAdd: false });
}

async function quickAddProduct(req, res) {
  return handleCreateProduct(req, res, { isQuickAdd: true });
}

async function updateProduct(req, res) {
  const id = parseIdParam(req.params.id, 'ID Barang');
  const parsed = updateProductSchema.parse(req.body || {});

  const existing = await prisma.product.findUnique({
    where: { id },
    include: { units: true },
  });

  if (!existing || !existing.isActive) {
    throw new AppError(404, 'Data barang tidak ditemukan.');
  }

  if (parsed.category_id !== undefined && parsed.category_id !== existing.categoryId) {
    const category = await prisma.category.findUnique({
      where: { id: parsed.category_id },
    });
    if (!category) {
      throw new AppError(404, 'Kategori barang yang dipilih tidak ditemukan.');
    }
  }

  const effectiveSatuanDasar = parsed.satuan_dasar ?? existing.satuanDasar;
  if (parsed.product_units !== undefined) {
    validateUniqueUnits(parsed.product_units, effectiveSatuanDasar);
  } else if (parsed.satuan_dasar !== undefined && existing.units.length > 0) {
    validateUniqueUnits(
      existing.units.map((u) => ({ nama_satuan: u.namaSatuan })),
      effectiveSatuanDasar
    );
  }

  const newUploadedFotoUrl = req.file ? toUploadUrl('products', req.file.filename) : null;
  const shouldRemoveOldFoto = Boolean(newUploadedFotoUrl || parsed.remove_foto);
  const oldFotoUrlToDelete = shouldRemoveOldFoto ? existing.foto_url : null;

  let nextFotoUrl = existing.foto_url;
  if (newUploadedFotoUrl) {
    nextFotoUrl = newUploadedFotoUrl;
  } else if (parsed.remove_foto) {
    nextFotoUrl = null;
  }

  const updatedProduct = await prisma.$transaction(async (tx) => {
    const oldEceran = Number(Number(existing.hargaEceran).toFixed(2));
    const oldReseller = Number(Number(existing.hargaReseller).toFixed(2));
    const nextEceran =
      parsed.harga_eceran !== undefined ? parsed.harga_eceran : oldEceran;
    const nextReseller =
      parsed.harga_reseller !== undefined ? parsed.harga_reseller : oldReseller;

    if (Math.abs(nextEceran - oldEceran) >= 0.01) {
      await tx.priceHistory.create({
        data: {
          productId: id,
          userId: req.user.id,
          tipeHarga: 'ECERAN',
          hargaLama: toDecStr(oldEceran, 2),
          hargaBaru: toDecStr(nextEceran, 2),
        },
      });
    }

    if (Math.abs(nextReseller - oldReseller) >= 0.01) {
      await tx.priceHistory.create({
        data: {
          productId: id,
          userId: req.user.id,
          tipeHarga: 'RESELLER',
          hargaLama: toDecStr(oldReseller, 2),
          hargaBaru: toDecStr(nextReseller, 2),
        },
      });
    }

    const oldStok = Number(Number(existing.stokSaatIni).toFixed(3));
    const nextStok =
      parsed.stok_saat_ini !== undefined ? parsed.stok_saat_ini : oldStok;
    const selisihStok = Number((nextStok - oldStok).toFixed(3));

    if (Math.abs(selisihStok) >= 0.001) {
      await tx.stockOpname.create({
        data: {
          productId: id,
          userId: req.user.id,
          approvedBy: req.user.id,
          stokSistem: toDecStr(oldStok, 3),
          stokFisik: toDecStr(nextStok, 3),
          selisih: toDecStr(selisihStok, 3),
          catatan: 'Penyesuaian stok melalui Ubah Barang',
        },
      });

      await tx.stockMovement.create({
        data: {
          productId: id,
          userId: req.user.id,
          tipe: 'OPNAME',
          qtyPerubahan: toDecStr(selisihStok, 3),
          catatan: 'Penyesuaian stok melalui Ubah Barang',
        },
      });
    }

    if (parsed.product_units !== undefined) {
      await tx.productUnit.deleteMany({ where: { productId: id } });
      if (parsed.product_units.length > 0) {
        await tx.productUnit.createMany({
          data: parsed.product_units.map((u) => ({
            productId: id,
            namaSatuan: u.nama_satuan,
            nilaiKonversi: toDecStr(u.nilai_konversi, 3),
            hargaEceranSatuan:
              u.harga_eceran_satuan !== null ? toDecStr(u.harga_eceran_satuan, 2) : null,
            hargaResellerSatuan:
              u.harga_reseller_satuan !== null
                ? toDecStr(u.harga_reseller_satuan, 2)
                : null,
          })),
        });
      }
    }

    const updateData = {
      ...(parsed.nama !== undefined ? { nama: parsed.nama } : {}),
      ...(parsed.category_id !== undefined ? { categoryId: parsed.category_id } : {}),
      ...(parsed.merek !== undefined ? { merek: parsed.merek } : {}),
      ...(parsed.lokasi_rak !== undefined ? { lokasiRak: parsed.lokasi_rak } : {}),
      ...(parsed.satuan_dasar !== undefined ? { satuanDasar: parsed.satuan_dasar } : {}),
      ...(parsed.stok_saat_ini !== undefined
        ? { stokSaatIni: toDecStr(parsed.stok_saat_ini, 3) }
        : {}),
      ...(parsed.stok_minimum !== undefined
        ? { stokMinimum: toDecStr(parsed.stok_minimum, 3) }
        : {}),
      ...(parsed.harga_eceran !== undefined
        ? { hargaEceran: toDecStr(parsed.harga_eceran, 2) }
        : {}),
      ...(parsed.harga_reseller !== undefined
        ? { hargaReseller: toDecStr(parsed.harga_reseller, 2) }
        : {}),
      ...(parsed.min_qty_reseller !== undefined
        ? {
            minQtyReseller:
              parsed.min_qty_reseller !== null
                ? toDecStr(parsed.min_qty_reseller, 3)
                : null,
          }
        : {}),
      foto_url: nextFotoUrl,
    };

    const updated = await tx.product.update({
      where: { id },
      data: updateData,
      include: {
        category: true,
        units: { orderBy: { id: 'asc' } },
        priceHistories: {
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, nama: true, username: true } },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UBAH_PRODUK',
        detail: `Memperbarui data barang "${updated.nama}" (#${updated.id})`,
      },
    });

    return updated;
  });

  if (oldFotoUrlToDelete && oldFotoUrlToDelete !== nextFotoUrl) {
    removeUploadedFile(oldFotoUrlToDelete);
  }

  res.json({
    success: true,
    message: 'Data barang berhasil diperbarui.',
    data: formatProduct(updatedProduct),
  });
}

async function replaceProductUnits(req, res) {
  const id = parseIdParam(req.params.id, 'ID Barang');
  const { product_units } = replaceUnitsBodySchema.parse(req.body || {});

  const existing = await prisma.product.findUnique({
    where: { id },
  });
  if (!existing || !existing.isActive) {
    throw new AppError(404, 'Data barang tidak ditemukan.');
  }

  validateUniqueUnits(product_units, existing.satuanDasar);

  const updatedProduct = await prisma.$transaction(async (tx) => {
    await tx.productUnit.deleteMany({ where: { productId: id } });
    if (product_units.length > 0) {
      await tx.productUnit.createMany({
        data: product_units.map((u) => ({
          productId: id,
          namaSatuan: u.nama_satuan,
          nilaiKonversi: toDecStr(u.nilai_konversi, 3),
          hargaEceranSatuan:
            u.harga_eceran_satuan !== null ? toDecStr(u.harga_eceran_satuan, 2) : null,
          hargaResellerSatuan:
            u.harga_reseller_satuan !== null
              ? toDecStr(u.harga_reseller_satuan, 2)
              : null,
        })),
      });
    }

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UBAH_KONVERSI_SATUAN',
        detail: `Memperbarui ${product_units.length} satuan konversi untuk barang "${existing.nama}" (#${id})`,
      },
    });

    return tx.product.findUnique({
      where: { id },
      include: {
        category: true,
        units: { orderBy: { id: 'asc' } },
      },
    });
  });

  res.json({
    success: true,
    message: 'Konversi satuan barang berhasil disimpan.',
    data: formatProduct(updatedProduct),
  });
}

async function getProductPriceHistories(req, res) {
  const id = parseIdParam(req.params.id, 'ID Barang');
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'Data barang tidak ditemukan.');
  }

  const histories = await prisma.priceHistory.findMany({
    where: { productId: id },
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, nama: true, username: true } },
    },
  });

  res.json({
    success: true,
    data: histories.map((ph) => ({
      id: ph.id,
      product_id: ph.productId,
      user_id: ph.userId,
      dicatat_oleh: ph.user ? ph.user.nama : undefined,
      user: ph.user
        ? { id: ph.user.id, nama: ph.user.nama, username: ph.user.username }
        : undefined,
      tipe_harga: ph.tipeHarga,
      harga_lama: toNum(ph.hargaLama),
      harga_baru: toNum(ph.hargaBaru),
      created_at: ph.createdAt,
    })),
  });
}

async function deleteProduct(req, res) {
  const id = parseIdParam(req.params.id, 'ID Barang');
  const existing = await prisma.product.findUnique({ where: { id } });

  if (!existing || !existing.isActive) {
    throw new AppError(404, 'Data barang tidak ditemukan.');
  }

  const alasan =
    typeof req.body?.alasan === 'string' && req.body.alasan.trim()
      ? req.body.alasan.trim()
      : typeof req.query?.alasan === 'string' && req.query.alasan.trim()
        ? req.query.alasan.trim()
        : null;

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id },
      data: { isActive: false },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'HAPUS_PRODUK',
        detail: `Menonaktifkan/menghapus barang "${existing.nama}" (#${id})${alasan ? ` — Alasan: ${alasan}` : ''}`,
      },
    });
  });

  res.json({
    success: true,
    message: `Barang "${existing.nama}" berhasil dihapus.`,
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

async function exportProductsCsv(req, res) {
  const where = await buildProductFilterWhere(req.query || {});
  const delimiter = req.query.delimiter === ';' ? ';' : ',';

  const products = await prisma.product.findMany({
    where,
    orderBy: { nama: 'asc' },
    include: {
      category: true,
    },
  });

  const headers = [
    'Nama Barang',
    'Kategori',
    'Merek',
    'Lokasi Rak',
    'Satuan Dasar',
    'Stok Saat Ini',
    'Stok Minimum',
    'Harga Eceran',
    'Harga Reseller',
    'Min Qty Reseller',
  ];

  const lines = [headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter)];

  for (const p of products) {
    const row = [
      p.nama,
      p.category ? p.category.nama : '',
      p.merek ?? '',
      p.lokasiRak ?? '',
      p.satuanDasar,
      toNum(p.stokSaatIni),
      toNum(p.stokMinimum),
      toNum(p.hargaEceran),
      toNum(p.hargaReseller),
      p.minQtyReseller !== null ? toNum(p.minQtyReseller) : '',
    ];
    lines.push(row.map((cell) => escapeCsvCell(cell, delimiter)).join(delimiter));
  }

  const csvBody = `\uFEFF${lines.join('\r\n')}`;
  const dateStr = formatLocalDate(new Date());
  const filename = `daftar-barang-tb-happy-jaya-${dateStr}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csvBody);
}

module.exports = {
  listProducts,
  getProductById,
  createProduct,
  quickAddProduct,
  updateProduct,
  replaceProductUnits,
  getProductPriceHistories,
  deleteProduct,
  exportProductsCsv,
};
