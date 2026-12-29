const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const { normalizeNumericInput, parseIdParam, toNum } = require('../lib/validators');
const { getLocalDayBounds, resolvePeriodRange } = require('../lib/date-code');
const { toUploadUrl } = require('../middlewares/upload.middleware');

function normalizeDeliveryStatus(raw) {
  if (!raw) return null;
  const s = String(raw).trim().toUpperCase().replace(/\s+/g, '_');
  if (s === 'DIPROSES' || s === 'SIAP_DIKIRIM') return 'DIPROSES';
  if (s === 'DIANTAR' || s === 'DALAM_PERJALANAN') return 'DIANTAR';
  if (s === 'SAMPAI' || s === 'TERKIRIM' || s === 'SELESAI') return 'SAMPAI';
  return null;
}

function getDeliveryStatusLabel(status) {
  if (status === 'DIPROSES') return 'Siap dikirim';
  if (status === 'DIANTAR') return 'Dalam perjalanan';
  if (status === 'SAMPAI') return 'Terkirim';
  return status;
}

const createDeliverySchema = z
  .object({
    transaction_id: z.any().optional(),
    transactionId: z.any().optional(),
    no_nota: z.string().optional(),
    alamat_kirim: z
      .string({ message: 'Alamat pengiriman wajib diisi.' })
      .trim()
      .min(1, 'Alamat pengiriman wajib diisi.'),
    no_hp_penerima: z
      .string({ message: 'Nomor HP penerima wajib diisi.' })
      .trim()
      .min(1, 'Nomor HP penerima wajib diisi.'),
    nama_kurir: z.string().nullable().optional(),
  })
  .transform((data, ctx) => {
    const rawTxId =
      data.transaction_id !== undefined ? data.transaction_id : data.transactionId;
    let transactionId = null;
    if (rawTxId !== undefined && rawTxId !== null && rawTxId !== '') {
      const parsed = normalizeNumericInput(rawTxId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['transaction_id'],
          message: 'ID transaksi tidak valid.',
        });
        return z.NEVER;
      }
      transactionId = parsed;
    }

    const noNota = (data.no_nota ?? '').trim() || null;
    if (!transactionId && !noNota) {
      ctx.addIssue({
        code: 'custom',
        path: ['transaction_id'],
        message: 'Pilih nomor nota transaksi yang akan dikirim.',
      });
      return z.NEVER;
    }

    return {
      transaction_id: transactionId,
      no_nota: noNota,
      alamat_kirim: data.alamat_kirim,
      no_hp_penerima: data.no_hp_penerima,
      nama_kurir:
        typeof data.nama_kurir === 'string' && data.nama_kurir.trim()
          ? data.nama_kurir.trim()
          : null,
    };
  });

const updateDeliverySchema = z
  .object({
    status: z.string().optional(),
    alamat_kirim: z.string().optional(),
    no_hp_penerima: z.string().optional(),
    nama_kurir: z.string().nullable().optional(),
    nama_penerima: z.string().optional(),
    catatan: z.string().optional(),
  })
  .transform((data, ctx) => {
    const out = {};
    if (data.status !== undefined) {
      const normalized = normalizeDeliveryStatus(data.status);
      if (!normalized) {
        ctx.addIssue({
          code: 'custom',
          path: ['status'],
          message:
            'Status pengiriman tidak valid (gunakan DIPROSES/Siap dikirim, DIANTAR/Dalam perjalanan, atau SAMPAI/Terkirim).',
        });
        return z.NEVER;
      }
      out.status = normalized;
    }

    if (data.alamat_kirim !== undefined) {
      const trimmed = data.alamat_kirim.trim();
      if (!trimmed) {
        ctx.addIssue({
          code: 'custom',
          path: ['alamat_kirim'],
          message: 'Alamat pengiriman tidak boleh kosong.',
        });
        return z.NEVER;
      }
      out.alamatKirim = trimmed;
    }

    if (data.no_hp_penerima !== undefined) {
      const trimmed = data.no_hp_penerima.trim();
      if (!trimmed) {
        ctx.addIssue({
          code: 'custom',
          path: ['no_hp_penerima'],
          message: 'Nomor HP penerima tidak boleh kosong.',
        });
        return z.NEVER;
      }
      out.noHpPenerima = trimmed;
    }

    if (data.nama_kurir !== undefined) {
      out.namaKurir =
        typeof data.nama_kurir === 'string' && data.nama_kurir.trim()
          ? data.nama_kurir.trim()
          : null;
    }

    out.nama_penerima = (data.nama_penerima ?? '').trim() || null;
    out.catatan = (data.catatan ?? '').trim() || null;

    return out;
  });

function formatDelivery(d) {
  return {
    id: d.id,
    transaction_id: d.transactionId,
    no_nota: d.transaction ? d.transaction.noNota : undefined,
    tanggal_transaksi: d.transaction ? d.transaction.tanggalTransaksi : undefined,
    total_akhir: d.transaction ? toNum(d.transaction.totalAkhir) : undefined,
    penerima_nama: d.transaction?.customer ? d.transaction.customer.nama : 'Pelanggan Umum',
    customer: d.transaction?.customer
      ? {
          id: d.transaction.customer.id,
          nama: d.transaction.customer.nama,
          no_hp: d.transaction.customer.noHp,
        }
      : null,
    alamat_kirim: d.alamatKirim,
    no_hp_penerima: d.noHpPenerima,
    nama_kurir: d.namaKurir,
    status: d.status,
    status_label: getDeliveryStatusLabel(d.status),
    surat_jalan_url: d.suratJalanUrl || null,
    updated_at: d.updatedAt,
    ...(d.transaction?.items
      ? {
          items: d.transaction.items.map((it) => ({
            id: it.id,
            product_id: it.productId,
            nama_barang: it.product ? it.product.nama : null,
            nama_satuan: it.namaSatuan,
            qty: toNum(it.qty),
          })),
        }
      : {}),
  };
}

async function listDeliveries(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const tab = typeof req.query.tab === 'string' ? req.query.tab.trim().toLowerCase() : '';
  const statusParam = req.query.status;

  const andConditions = [
    {
      transaction: {
        status: { not: 'BATAL' },
      },
    },
  ];

  if (statusParam && statusParam !== 'ALL' && statusParam !== 'SEMUA') {
    const normalized = normalizeDeliveryStatus(statusParam);
    if (normalized) {
      andConditions.push({ status: normalized });
    }
  }

  const todayBounds = getLocalDayBounds(new Date());

  if (tab === 'today' || tab === 'hari_ini') {
    andConditions.push({
      OR: [
        { status: { in: ['DIPROSES', 'DIANTAR'] } },
        { updatedAt: { gte: todayBounds.start, lte: todayBounds.end } },
        {
          transaction: {
            tanggalTransaksi: { gte: todayBounds.start, lte: todayBounds.end },
          },
        },
      ],
    });
  } else if (tab === 'history' || tab === 'riwayat') {
    if (!statusParam) {
      andConditions.push({ status: 'SAMPAI' });
    }
  } else if (req.query.date || req.query.start_date || req.query.end_date) {
    const { start, end } = resolvePeriodRange(req.query);
    andConditions.push({
      transaction: {
        tanggalTransaksi: { gte: start, lte: end },
      },
    });
  }

  if (search) {
    andConditions.push({
      OR: [
        { transaction: { noNota: { contains: search } } },
        { transaction: { customer: { nama: { contains: search } } } },
        { alamatKirim: { contains: search } },
        { noHpPenerima: { contains: search } },
        { namaKurir: { contains: search } },
      ],
    });
  }

  const where = { AND: andConditions };

  const [total, rows, siapDikirim, dalamPerjalanan, terkirimHariIni] = await Promise.all([
    prisma.delivery.count({ where }),
    prisma.delivery.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        transaction: {
          include: {
            customer: true,
          },
        },
      },
    }),
    prisma.delivery.count({
      where: { status: 'DIPROSES', transaction: { status: { not: 'BATAL' } } },
    }),
    prisma.delivery.count({
      where: { status: 'DIANTAR', transaction: { status: { not: 'BATAL' } } },
    }),
    prisma.delivery.count({
      where: {
        status: 'SAMPAI',
        updatedAt: { gte: todayBounds.start, lte: todayBounds.end },
        transaction: { status: { not: 'BATAL' } },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map(formatDelivery),
      summary: {
        siap_dikirim: siapDikirim,
        dalam_perjalanan: dalamPerjalanan,
        terkirim_hari_ini: terkirimHariIni,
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

async function getDeliveryById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pengiriman');
  const delivery = await prisma.delivery.findUnique({
    where: { id },
    include: {
      transaction: {
        include: {
          customer: true,
          items: {
            include: {
              product: { select: { id: true, nama: true, satuanDasar: true } },
            },
          },
        },
      },
    },
  });

  if (!delivery) {
    throw new AppError(404, 'Data pengiriman tidak ditemukan.');
  }

  res.json({
    success: true,
    data: formatDelivery(delivery),
  });
}

async function createDelivery(req, res) {
  const parsed = createDeliverySchema.parse(req.body || {});

  const created = await prisma.$transaction(async (tx) => {
    const txRecord = parsed.transaction_id
      ? await tx.transaction.findUnique({
          where: { id: parsed.transaction_id },
          include: { delivery: true },
        })
      : await tx.transaction.findUnique({
          where: { noNota: parsed.no_nota },
          include: { delivery: true },
        });

    if (!txRecord) {
      throw new AppError(404, 'Nota transaksi tidak ditemukan.');
    }

    if (txRecord.status === 'BATAL') {
      throw new AppError(400, 'Tidak dapat membuat pengiriman untuk nota yang sudah dibatalkan.');
    }

    if (txRecord.delivery) {
      throw new AppError(
        409,
        `Nota ${txRecord.noNota} sudah terdaftar di daftar pengiriman.`
      );
    }

    const deliv = await tx.delivery.create({
      data: {
        transactionId: txRecord.id,
        alamatKirim: parsed.alamat_kirim,
        noHpPenerima: parsed.no_hp_penerima,
        namaKurir: parsed.nama_kurir,
        status: 'DIPROSES',
      },
      include: {
        transaction: {
          include: { customer: true },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'BUAT_PENGIRIMAN',
        detail: `Menjadwalkan pengiriman nota ${txRecord.noNota} ke "${parsed.alamat_kirim}"`,
      },
    });

    return deliv;
  });

  res.status(201).json({
    success: true,
    message: 'Jadwal pengiriman berhasil dibuat.',
    data: formatDelivery(created),
  });
}

async function updateDeliveryStatus(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pengiriman');
  const parsed = updateDeliverySchema.parse(req.body || {});
  const uploadedProofUrl = req.file ? toUploadUrl('deliveries', req.file.filename) : null;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.delivery.findUnique({
      where: { id },
      include: {
        transaction: { select: { id: true, noNota: true, status: true } },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Data pengiriman tidak ditemukan.');
    }

    const updateData = {};
    if (parsed.status !== undefined) updateData.status = parsed.status;
    if (parsed.alamatKirim !== undefined) updateData.alamatKirim = parsed.alamatKirim;
    if (parsed.noHpPenerima !== undefined) updateData.noHpPenerima = parsed.noHpPenerima;
    if (parsed.namaKurir !== undefined) updateData.namaKurir = parsed.namaKurir;
    if (uploadedProofUrl) updateData.suratJalanUrl = uploadedProofUrl;

    const deliv = await tx.delivery.update({
      where: { id },
      data: updateData,
      include: {
        transaction: {
          include: { customer: true },
        },
      },
    });

    const extraNotes = [
      parsed.nama_penerima ? `Penerima: ${parsed.nama_penerima}` : null,
      parsed.catatan ? `Catatan: ${parsed.catatan}` : null,
    ]
      .filter(Boolean)
      .join(', ');

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UPDATE_PENGIRIMAN',
        detail: `Status pengiriman nota ${existing.transaction.noNota} -> ${getDeliveryStatusLabel(deliv.status)}${extraNotes ? ` (${extraNotes})` : ''}`,
      },
    });

    return deliv;
  });

  res.json({
    success: true,
    message: `Status pengiriman diperbarui menjadi "${getDeliveryStatusLabel(updated.status)}".`,
    data: formatDelivery(updated),
  });
}

module.exports = {
  listDeliveries,
  getDeliveryById,
  createDelivery,
  updateDeliveryStatus,
};
