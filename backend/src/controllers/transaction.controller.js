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
  resolvePeriodRange,
  generateDailyCode,
  resolveUnitConversion,
} = require('../lib/date-code');
const { toUploadUrl } = require('../middlewares/upload.middleware');

function preprocessJsonObject(val) {
  if (val === undefined || val === null || val === '') return undefined;
  if (typeof val === 'object') return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}

const checkoutItemSchema = z
  .object({
    product_id: z.any().optional(),
    productId: z.any().optional(),
    qty: z.any().optional(),
    nama_satuan: z.string().optional(),
    namaSatuan: z.string().optional(),
    satuan: z.string().optional(),
  })
  .transform((item, ctx) => {
    const rawProdId = item.product_id !== undefined ? item.product_id : item.productId;
    const productId = normalizeNumericInput(rawProdId);
    if (!Number.isInteger(productId) || productId <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['product_id'],
        message: 'ID barang pada keranjang tidak valid.',
      });
      return z.NEVER;
    }

    const qty = normalizeNumericInput(item.qty);
    if (qty === undefined || qty === null || typeof qty !== 'number' || Number.isNaN(qty) || qty <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['qty'],
        message: 'Kuantitas barang harus lebih dari 0.',
      });
      return z.NEVER;
    }

    const namaSatuan = (item.nama_satuan ?? item.namaSatuan ?? item.satuan ?? '').trim() || null;

    return {
      product_id: productId,
      qty: Number(qty.toFixed(3)),
      nama_satuan: namaSatuan,
    };
  });

const checkoutSchema = z
  .object({
    tipe_pembeli: z.string().optional(),
    tipePembeli: z.string().optional(),
    metode_bayar: z.string().optional(),
    metodeBayar: z.string().optional(),
    customer_id: z.any().optional(),
    customerId: z.any().optional(),
    diskon: z.any().optional(),
    uang_diterima: z.any().optional(),
    uangDiterima: z.any().optional(),
    jatuh_tempo: z.any().optional(),
    jatuhTempo: z.any().optional(),
    perlu_diantar: z.any().optional(),
    perluDiantar: z.any().optional(),
    alamat_kirim: z.string().optional(),
    no_hp_penerima: z.string().optional(),
    nama_kurir: z.string().optional(),
    delivery: z.preprocess(preprocessJsonObject, z.any().optional()),
    items: z.preprocess(
      preprocessJsonArray,
      z.array(checkoutItemSchema, { message: 'Daftar barang belanja wajib diisi.' })
    ),
  })
  .transform((data, ctx) => {
    if (!data.items || data.items.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Keranjang belanja masih kosong.',
      });
      return z.NEVER;
    }

    const tipePembeli = String(data.tipe_pembeli ?? data.tipePembeli ?? 'ECERAN')
      .trim()
      .toUpperCase();
    if (tipePembeli !== 'ECERAN' && tipePembeli !== 'RESELLER') {
      ctx.addIssue({
        code: 'custom',
        path: ['tipe_pembeli'],
        message: 'Tipe pembeli harus ECERAN atau RESELLER.',
      });
      return z.NEVER;
    }

    const metodeBayar = String(data.metode_bayar ?? data.metodeBayar ?? 'TUNAI')
      .trim()
      .toUpperCase();
    if (!['TUNAI', 'TRANSFER', 'QRIS', 'TEMPO'].includes(metodeBayar)) {
      ctx.addIssue({
        code: 'custom',
        path: ['metode_bayar'],
        message: 'Metode pembayaran harus TUNAI, TRANSFER, QRIS, atau TEMPO.',
      });
      return z.NEVER;
    }

    const rawCust = data.customer_id !== undefined ? data.customer_id : data.customerId;
    let customerId = null;
    if (rawCust !== undefined && rawCust !== null && rawCust !== '') {
      const parsedCust = normalizeNumericInput(rawCust);
      if (!Number.isInteger(parsedCust) || parsedCust <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['customer_id'],
          message: 'Pelanggan yang dipilih tidak valid.',
        });
        return z.NEVER;
      }
      customerId = parsedCust;
    }

    let diskon = 0;
    if (data.diskon !== undefined && data.diskon !== null && data.diskon !== '') {
      const parsedDiskon = normalizeNumericInput(data.diskon);
      if (typeof parsedDiskon !== 'number' || Number.isNaN(parsedDiskon) || parsedDiskon < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['diskon'],
          message: 'Diskon harus berupa angka minimal 0.',
        });
        return z.NEVER;
      }
      diskon = Number(parsedDiskon.toFixed(2));
    }

    const rawUang = data.uang_diterima !== undefined ? data.uang_diterima : data.uangDiterima;
    let uangDiterima = null;
    if (rawUang !== undefined && rawUang !== null && rawUang !== '') {
      const parsedUang = normalizeNumericInput(rawUang);
      if (typeof parsedUang !== 'number' || Number.isNaN(parsedUang) || parsedUang < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['uang_diterima'],
          message: 'Uang diterima harus berupa angka yang valid.',
        });
        return z.NEVER;
      }
      uangDiterima = Number(parsedUang.toFixed(2));
    }

    const rawJatuhTempo = data.jatuh_tempo !== undefined ? data.jatuh_tempo : data.jatuhTempo;
    const rawPerluDiantar =
      data.perlu_diantar !== undefined ? data.perlu_diantar : data.perluDiantar;
    const perluDiantar =
      rawPerluDiantar === true ||
      rawPerluDiantar === 'true' ||
      rawPerluDiantar === '1' ||
      Boolean(data.delivery);

    const deliveryObj = typeof data.delivery === 'object' && data.delivery ? data.delivery : {};

    return {
      tipe_pembeli: tipePembeli,
      metode_bayar: metodeBayar,
      customer_id: customerId,
      diskon,
      uang_diterima: uangDiterima,
      jatuh_tempo_raw: rawJatuhTempo,
      perlu_diantar: perluDiantar,
      delivery_info: {
        alamat_kirim: (
          deliveryObj.alamat_kirim ??
          deliveryObj.alamatKirim ??
          data.alamat_kirim ??
          ''
        ).trim(),
        no_hp_penerima: (
          deliveryObj.no_hp_penerima ??
          deliveryObj.noHpPenerima ??
          data.no_hp_penerima ??
          ''
        ).trim(),
        nama_kurir: (
          deliveryObj.nama_kurir ??
          deliveryObj.namaKurir ??
          data.nama_kurir ??
          ''
        ).trim(),
      },
      items: data.items,
    };
  });

const voidSchema = z
  .object({
    alasan: z.string().optional(),
    void_reason: z.string().optional(),
    voidReason: z.string().optional(),
  })
  .transform((data, ctx) => {
    const reason = (data.alasan ?? data.void_reason ?? data.voidReason ?? '').trim();
    if (!reason) {
      ctx.addIssue({
        code: 'custom',
        path: ['alasan'],
        message: 'Alasan pembatalan (Void) nota wajib diisi.',
      });
      return z.NEVER;
    }
    return { alasan: reason };
  });

function getDeliveryStatusLabel(status) {
  if (status === 'DIPROSES') return 'Siap dikirim';
  if (status === 'DIANTAR') return 'Dalam perjalanan';
  if (status === 'SAMPAI') return 'Terkirim';
  return status;
}

function formatTransaction(txRecord) {
  return {
    id: txRecord.id,
    no_nota: txRecord.noNota,
    tanggal_transaksi: txRecord.tanggalTransaksi,
    user_id: txRecord.userId,
    kasir: txRecord.user
      ? {
          id: txRecord.user.id,
          nama: txRecord.user.nama,
          username: txRecord.user.username,
        }
      : undefined,
    customer_id: txRecord.customerId,
    customer: txRecord.customer
      ? {
          id: txRecord.customer.id,
          nama: txRecord.customer.nama,
          no_hp: txRecord.customer.noHp,
          alamat: txRecord.customer.alamat,
          tipe_pelanggan: txRecord.customer.tipePelanggan,
        }
      : null,
    tipe_pembeli: txRecord.tipePembeli,
    metode_bayar: txRecord.metodeBayar,
    subtotal: toNum(txRecord.subtotal),
    diskon: toNum(txRecord.diskon),
    total_akhir: toNum(txRecord.totalAkhir),
    uang_diterima: toNum(txRecord.uangDiterima),
    kembalian: toNum(txRecord.kembalian),
    status: txRecord.status,
    jatuh_tempo: txRecord.jatuhTempo,
    sisa_tagihan: toNum(txRecord.sisaTagihan),
    bukti_bayar_url: txRecord.buktiBayarUrl || null,
    void_reason: txRecord.voidReason || null,
    void_approved_by: txRecord.voidApprovedBy || null,
    void_approver: txRecord.voidApprover
      ? {
          id: txRecord.voidApprover.id,
          nama: txRecord.voidApprover.nama,
          username: txRecord.voidApprover.username,
        }
      : null,
    created_at: txRecord.createdAt,
    ...(txRecord.items
      ? {
          items: txRecord.items.map((item) => ({
            id: item.id,
            transaction_id: item.transactionId,
            product_id: item.productId,
            nama_barang: item.product ? item.product.nama : undefined,
            satuan_dasar: item.product ? item.product.satuanDasar : undefined,
            nama_satuan: item.namaSatuan,
            qty: toNum(item.qty),
            harga_saat_transaksi: toNum(item.hargaSaatTransaksi),
            subtotal: toNum(item.subtotal),
          })),
        }
      : {}),
    ...(txRecord.delivery !== undefined
      ? {
          delivery: txRecord.delivery
            ? {
                id: txRecord.delivery.id,
                transaction_id: txRecord.delivery.transactionId,
                alamat_kirim: txRecord.delivery.alamatKirim,
                no_hp_penerima: txRecord.delivery.noHpPenerima,
                nama_kurir: txRecord.delivery.namaKurir,
                status: txRecord.delivery.status,
                status_label: getDeliveryStatusLabel(txRecord.delivery.status),
                surat_jalan_url: txRecord.delivery.suratJalanUrl,
                updated_at: txRecord.delivery.updatedAt,
              }
            : null,
        }
      : {}),
    ...(txRecord.debtPayments
      ? {
          debt_payments: txRecord.debtPayments.map((dp) => ({
            id: dp.id,
            transaction_id: dp.transactionId,
            user_id: dp.userId,
            tanggal_bayar: dp.tanggalBayar,
            jumlah_bayar: toNum(dp.jumlahBayar),
            metode_bayar: dp.metodeBayar,
            bukti_bayar_url: dp.buktiBayarUrl,
          })),
        }
      : {}),
  };
}

/**
 * Hitung harga satuan berdasarkan tipe pembeli (ECERAN / RESELLER),
 * syarat min_qty_reseller (dalam satuan dasar), serta konversi product_units.
 */
function resolveItemUnitPrice(product, unitInfo, tipePembeli, totalBaseQtyForProduct) {
  let effectivePriceType = tipePembeli;
  if (effectivePriceType === 'RESELLER') {
    const minReseller =
      product.minQtyReseller !== null ? Number(product.minQtyReseller) : 0;
    if (minReseller > 0 && totalBaseQtyForProduct < minReseller) {
      effectivePriceType = 'ECERAN';
    }
  }

  if (unitInfo.isBaseUnit) {
    return effectivePriceType === 'RESELLER'
      ? Number(Number(product.hargaReseller).toFixed(2))
      : Number(Number(product.hargaEceran).toFixed(2));
  }

  const u = unitInfo.matchedUnit;
  if (effectivePriceType === 'RESELLER') {
    if (u.hargaResellerSatuan !== null && u.hargaResellerSatuan !== undefined) {
      return Number(Number(u.hargaResellerSatuan).toFixed(2));
    }
    return Number((Number(product.hargaReseller) * unitInfo.nilaiKonversi).toFixed(2));
  }

  if (u.hargaEceranSatuan !== null && u.hargaEceranSatuan !== undefined) {
    return Number(Number(u.hargaEceranSatuan).toFixed(2));
  }
  return Number((Number(product.hargaEceran) * unitInfo.nilaiKonversi).toFixed(2));
}

async function createTransaction(req, res) {
  const parsed = checkoutSchema.parse(req.body || {});
  const uploadedProofUrl = req.file ? toUploadUrl('payments', req.file.filename) : null;

  let jatuhTempoDate = null;
  if (parsed.metode_bayar === 'TEMPO') {
    if (!parsed.customer_id) {
      throw new AppError(400, 'Nota Tempo / Bon wajib memilih pelanggan.');
    }
    if (!parsed.jatuh_tempo_raw) {
      throw new AppError(400, 'Nota Tempo / Bon wajib mengisi tanggal jatuh tempo.');
    }
    jatuhTempoDate = parseFlexibleDate(parsed.jatuh_tempo_raw, 'Tanggal jatuh tempo');
  } else if (parsed.jatuh_tempo_raw) {
    jatuhTempoDate = parseFlexibleDate(parsed.jatuh_tempo_raw, 'Tanggal jatuh tempo');
  }

  const createdTx = await prisma.$transaction(async (tx) => {
    let customer = null;
    if (parsed.customer_id) {
      customer = await tx.customer.findUnique({
        where: { id: parsed.customer_id },
      });
      if (!customer) {
        throw new AppError(404, 'Data pelanggan tidak ditemukan.');
      }
    }

    const uniqueProductIds = [...new Set(parsed.items.map((i) => i.product_id))];
    const products = await tx.product.findMany({
      where: {
        id: { in: uniqueProductIds },
        isActive: true,
      },
      include: {
        units: true,
      },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));
    for (const pid of uniqueProductIds) {
      if (!productMap.has(pid)) {
        throw new AppError(404, `Barang dengan ID #${pid} tidak ditemukan atau tidak aktif.`);
      }
    }

    // Tahap 1: Resolusi satuan & total pemakaian stok dasar per produk
    const baseQtyByProduct = new Map();
    const resolvedItemsDraft = [];

    for (const item of parsed.items) {
      const product = productMap.get(item.product_id);
      const unitInfo = resolveUnitConversion(product, item.nama_satuan);
      const qtyDasar = Number((item.qty * unitInfo.nilaiKonversi).toFixed(3));

      if (qtyDasar <= 0) {
        throw new AppError(400, `Kuantitas konversi untuk "${product.nama}" tidak valid.`);
      }

      const prevTotal = baseQtyByProduct.get(product.id) || 0;
      baseQtyByProduct.set(product.id, Number((prevTotal + qtyDasar).toFixed(3)));

      resolvedItemsDraft.push({
        product,
        qty: item.qty,
        unitInfo,
        qtyDasar,
      });
    }

    // Validasi kecukupan stok untuk setiap produk
    for (const [productId, totalNeededBase] of baseQtyByProduct.entries()) {
      const product = productMap.get(productId);
      const available = Number(product.stokSaatIni);
      if (available + 1e-9 < totalNeededBase) {
        throw new AppError(
          400,
          `Stok "${product.nama}" tidak mencukupi (tersedia: ${available} ${product.satuanDasar}, dibutuhkan: ${totalNeededBase} ${product.satuanDasar}).`
        );
      }
    }

    // Tahap 2: Hitung harga satuan, subtotal, diskon, dan total akhir
    let subtotal = 0;
    const preparedItems = resolvedItemsDraft.map((draft) => {
      const totalBaseForProd = baseQtyByProduct.get(draft.product.id) || draft.qtyDasar;
      const hargaSaatTransaksi = resolveItemUnitPrice(
        draft.product,
        draft.unitInfo,
        parsed.tipe_pembeli,
        totalBaseForProd
      );
      const itemSubtotal = Number((draft.qty * hargaSaatTransaksi).toFixed(2));
      subtotal = Number((subtotal + itemSubtotal).toFixed(2));

      return {
        product: draft.product,
        productId: draft.product.id,
        namaSatuan: draft.unitInfo.namaSatuan,
        qty: draft.qty,
        qtyDasar: draft.qtyDasar,
        hargaSaatTransaksi,
        subtotal: itemSubtotal,
      };
    });

    if (parsed.diskon > subtotal) {
      throw new AppError(400, 'Nominal diskon tidak boleh melebihi subtotal belanja.');
    }

    const totalAkhir = Number((subtotal - parsed.diskon).toFixed(2));

    // Tahap 3: Validasi pembayaran berdasarkan metode_bayar
    let uangDiterima = 0;
    let kembalian = 0;
    let sisaTagihan = 0;
    let status = 'LUNAS';

    if (parsed.metode_bayar === 'TUNAI') {
      uangDiterima = parsed.uang_diterima !== null ? parsed.uang_diterima : totalAkhir;
      if (uangDiterima + 1e-9 < totalAkhir) {
        throw new AppError(
          400,
          `Uang diterima (Rp ${uangDiterima.toLocaleString('id-ID')}) kurang dari total bayar (Rp ${totalAkhir.toLocaleString('id-ID')}).`
        );
      }
      kembalian = Number((uangDiterima - totalAkhir).toFixed(2));
      status = 'LUNAS';
    } else if (parsed.metode_bayar === 'TRANSFER' || parsed.metode_bayar === 'QRIS') {
      uangDiterima = parsed.uang_diterima !== null ? parsed.uang_diterima : totalAkhir;
      if (uangDiterima + 1e-9 < totalAkhir) {
        throw new AppError(
          400,
          `Nominal pembayaran ${parsed.metode_bayar} kurang dari total bayar.`
        );
      }
      kembalian = 0;
      status = 'LUNAS';
    } else if (parsed.metode_bayar === 'TEMPO') {
      uangDiterima = parsed.uang_diterima !== null ? parsed.uang_diterima : 0;
      if (uangDiterima > totalAkhir) {
        throw new AppError(400, 'Uang muka (DP) pada nota Tempo tidak boleh melebihi total bayar.');
      }
      sisaTagihan = Number((totalAkhir - uangDiterima).toFixed(2));
      kembalian = 0;
      status = sisaTagihan > 0 ? 'TEMPO' : 'LUNAS';
    }

    const now = new Date();
    const noNota = await generateDailyCode(tx, {
      model: 'transaction',
      field: 'noNota',
      prefix: 'NT',
      date: now,
    });

    // Simpan header transaksi & rincian item
    const transaction = await tx.transaction.create({
      data: {
        noNota,
        tanggalTransaksi: now,
        userId: req.user.id,
        customerId: parsed.customer_id,
        tipePembeli: parsed.tipe_pembeli,
        metodeBayar: parsed.metode_bayar,
        subtotal: toDecStr(subtotal, 2),
        diskon: toDecStr(parsed.diskon, 2),
        totalAkhir: toDecStr(totalAkhir, 2),
        uangDiterima: toDecStr(uangDiterima, 2),
        kembalian: toDecStr(kembalian, 2),
        status,
        jatuhTempo: jatuhTempoDate,
        sisaTagihan: toDecStr(sisaTagihan, 2),
        buktiBayarUrl: uploadedProofUrl,
        items: {
          create: preparedItems.map((pi) => ({
            productId: pi.productId,
            namaSatuan: pi.namaSatuan,
            qty: toDecStr(pi.qty, 3),
            hargaSaatTransaksi: toDecStr(pi.hargaSaatTransaksi, 2),
            subtotal: toDecStr(pi.subtotal, 2),
          })),
        },
        ...(parsed.perlu_diantar
          ? {
              delivery: {
                create: {
                  alamatKirim:
                    parsed.delivery_info.alamat_kirim ||
                    customer?.alamat ||
                    'Alamat pengiriman diatur di menu Pengiriman',
                  noHpPenerima:
                    parsed.delivery_info.no_hp_penerima || customer?.noHp || '-',
                  namaKurir: parsed.delivery_info.nama_kurir || null,
                  status: 'DIPROSES',
                },
              },
            }
          : {}),
      },
    });

    // Potong stok secara atomik & catat stock_movements
    for (const [productId, totalDeduction] of baseQtyByProduct.entries()) {
      const product = productMap.get(productId);
      const nextStock = Number((Number(product.stokSaatIni) - totalDeduction).toFixed(3));
      await tx.product.update({
        where: { id: productId },
        data: {
          stokSaatIni: toDecStr(nextStock, 3),
        },
      });
    }

    for (const pi of preparedItems) {
      await tx.stockMovement.create({
        data: {
          productId: pi.productId,
          userId: req.user.id,
          tipe: 'KELUAR_PENJUALAN',
          qtyPerubahan: toDecStr(-pi.qtyDasar, 3),
          catatan: `Penjualan ${noNota} (${pi.qty} ${pi.namaSatuan})`,
        },
      });
    }

    // Jika pembayaran TUNAI dan ada shift aktif, perbarui total_penjualan_tunai
    if (parsed.metode_bayar === 'TUNAI') {
      const activeShift = await tx.cashierShift.findFirst({
        where: { status: 'BUKA' },
        orderBy: { waktuBuka: 'desc' },
      });
      if (activeShift) {
        const updatedCashSales = Number(
          (Number(activeShift.totalPenjualanTunai) + totalAkhir).toFixed(2)
        );
        await tx.cashierShift.update({
          where: { id: activeShift.id },
          data: {
            totalPenjualanTunai: toDecStr(updatedCashSales, 2),
          },
        });
      }
    }

    return tx.transaction.findUnique({
      where: { id: transaction.id },
      include: {
        user: { select: { id: true, nama: true, username: true } },
        customer: true,
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
        delivery: true,
        debtPayments: true,
      },
    });
  });

  res.status(201).json({
    success: true,
    message: 'Transaksi berhasil disimpan.',
    data: formatTransaction(createdTx),
  });
}

function buildTransactionListWhere(query = {}) {
  const where = {};

  if (query.status && query.status !== 'ALL' && query.status !== 'SEMUA') {
    const status = String(query.status).trim().toUpperCase();
    if (['LUNAS', 'TEMPO', 'BATAL'].includes(status)) {
      where.status = status;
    }
  }

  if (query.metode_bayar && query.metode_bayar !== 'ALL') {
    const metode = String(query.metode_bayar).trim().toUpperCase();
    if (['TUNAI', 'TRANSFER', 'QRIS', 'TEMPO'].includes(metode)) {
      where.metodeBayar = metode;
    }
  }

  if (query.customer_id) {
    const cid = Number(query.customer_id);
    if (Number.isInteger(cid) && cid > 0) {
      where.customerId = cid;
    }
  }

  const hasDateFilter = Boolean(
    query.date || query.start_date || query.end_date || query.month || query.year || query.period
  );
  if (hasDateFilter) {
    const { start, end } = resolvePeriodRange(query);
    where.tanggalTransaksi = { gte: start, lte: end };
  }

  const search = typeof query.search === 'string' ? query.search.trim() : '';
  if (search) {
    where.OR = [
      { noNota: { contains: search } },
      { customer: { nama: { contains: search } } },
    ];
  }

  return where;
}

async function listTransactions(req, res) {
  const where = buildTransactionListWhere(req.query || {});
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

  const [total, rows] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.findMany({
      where,
      orderBy: { tanggalTransaksi: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, nama: true, username: true } },
        customer: true,
        voidApprover: { select: { id: true, nama: true, username: true } },
        delivery: true,
        _count: { select: { items: true } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((row) => ({
        ...formatTransaction(row),
        jumlah_item: row._count?.items ?? 0,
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

async function getTransactionDetail(req, res) {
  const id = parseIdParam(req.params.id, 'ID Transaksi');
  const txRecord = await prisma.transaction.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, nama: true, username: true } },
      voidApprover: { select: { id: true, nama: true, username: true } },
      customer: true,
      items: {
        include: {
          product: { select: { id: true, nama: true, satuanDasar: true } },
        },
      },
      delivery: true,
      debtPayments: {
        orderBy: { tanggalBayar: 'desc' },
      },
    },
  });

  if (!txRecord) {
    throw new AppError(404, 'Nota transaksi tidak ditemukan.');
  }

  res.json({
    success: true,
    data: formatTransaction(txRecord),
  });
}

async function getTransactionByNota(req, res) {
  const noNota = String(req.params.noNota || '').trim();
  if (!noNota) {
    throw new AppError(400, 'Nomor nota wajib diisi.');
  }

  const txRecord = await prisma.transaction.findUnique({
    where: { noNota },
    include: {
      user: { select: { id: true, nama: true, username: true } },
      voidApprover: { select: { id: true, nama: true, username: true } },
      customer: true,
      items: {
        include: {
          product: { select: { id: true, nama: true, satuanDasar: true } },
        },
      },
      delivery: true,
      debtPayments: {
        orderBy: { tanggalBayar: 'desc' },
      },
    },
  });

  if (!txRecord) {
    throw new AppError(404, `Nota "${noNota}" tidak ditemukan.`);
  }

  res.json({
    success: true,
    data: formatTransaction(txRecord),
  });
}

async function voidTransaction(req, res) {
  const id = parseIdParam(req.params.id, 'ID Transaksi');
  const { alasan } = voidSchema.parse(req.body || {});

  const voidedTx = await prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: {
              include: { units: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Nota transaksi tidak ditemukan.');
    }

    if (existing.status === 'BATAL') {
      throw new AppError(400, `Nota ${existing.noNota} sudah dibatalkan sebelumnya.`);
    }

    // Hitung stok yang harus dikembalikan ke satuan dasar per produk
    const restoreByProduct = new Map();
    const itemMovements = [];

    for (const item of existing.items) {
      const product = item.product;
      let nilaiKonversi = 1;

      if (item.namaSatuan.trim().toLowerCase() !== product.satuanDasar.trim().toLowerCase()) {
        const matchedUnit = (product.units || []).find(
          (u) => u.namaSatuan.trim().toLowerCase() === item.namaSatuan.trim().toLowerCase()
        );
        if (matchedUnit) {
          nilaiKonversi = Number(matchedUnit.nilaiKonversi);
        }
      }

      const qtyRestore = Number((Number(item.qty) * nilaiKonversi).toFixed(3));
      const prev = restoreByProduct.get(product.id) || {
        product,
        totalRestore: 0,
      };
      prev.totalRestore = Number((prev.totalRestore + qtyRestore).toFixed(3));
      restoreByProduct.set(product.id, prev);

      itemMovements.push({
        productId: product.id,
        qtyRestore,
        qtyLabel: `${Number(item.qty)} ${item.namaSatuan}`,
      });
    }

    // 1. Update status transaksi menjadi BATAL & isi void_approved_by otomatis dengan user_id login
    await tx.transaction.update({
      where: { id },
      data: {
        status: 'BATAL',
        voidReason: alasan,
        voidApprovedBy: req.user.id,
        sisaTagihan: '0.00',
      },
    });

    // 2. Kembalikan stok ke tabel products
    for (const [productId, info] of restoreByProduct.entries()) {
      const freshProd = await tx.product.findUnique({ where: { id: productId } });
      const updatedStock = Number(
        (Number(freshProd.stokSaatIni) + info.totalRestore).toFixed(3)
      );
      await tx.product.update({
        where: { id: productId },
        data: {
          stokSaatIni: toDecStr(updatedStock, 3),
        },
      });
    }

    // 3. Catat ke stock_movements (tipe: VOID)
    for (const mv of itemMovements) {
      await tx.stockMovement.create({
        data: {
          productId: mv.productId,
          userId: req.user.id,
          tipe: 'VOID',
          qtyPerubahan: toDecStr(mv.qtyRestore, 3),
          catatan: `Void nota ${existing.noNota} (${mv.qtyLabel}): ${alasan}`,
        },
      });
    }

    // 4. Jika nota TUNAI terjadi pada shift yang saat ini masih BUKA, koreksi total_penjualan_tunai
    if (existing.metodeBayar === 'TUNAI') {
      const activeShift = await tx.cashierShift.findFirst({
        where: {
          status: 'BUKA',
          waktuBuka: { lte: existing.tanggalTransaksi },
        },
        orderBy: { waktuBuka: 'desc' },
      });
      if (activeShift) {
        const correctedCash = Math.max(
          0,
          Number((Number(activeShift.totalPenjualanTunai) - Number(existing.totalAkhir)).toFixed(2))
        );
        await tx.cashierShift.update({
          where: { id: activeShift.id },
          data: {
            totalPenjualanTunai: toDecStr(correctedCash, 2),
          },
        });
      }
    }

    // 5. Catat ke audit_logs
    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'VOID_TRANSAKSI',
        detail: `Membatalkan nota ${existing.noNota} senilai Rp ${Number(existing.totalAkhir).toLocaleString('id-ID')}. Alasan: ${alasan}`,
      },
    });

    return tx.transaction.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, nama: true, username: true } },
        voidApprover: { select: { id: true, nama: true, username: true } },
        customer: true,
        items: {
          include: {
            product: { select: { id: true, nama: true, satuanDasar: true } },
          },
        },
        delivery: true,
        debtPayments: true,
      },
    });
  });

  res.json({
    success: true,
    message: `Nota ${voidedTx.noNota} berhasil dibatalkan dan stok telah dikembalikan.`,
    data: formatTransaction(voidedTx),
  });
}

module.exports = {
  formatTransaction,
  buildTransactionListWhere,
  createTransaction,
  listTransactions,
  getTransactionDetail,
  getTransactionByNota,
  voidTransaction,
};
