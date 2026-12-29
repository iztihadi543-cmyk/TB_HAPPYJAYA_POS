const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const {
  normalizeNumericInput,
  parseIdParam,
  toNum,
  toDecStr,
} = require('../lib/validators');
const { parseFlexibleDate, getLocalDayBounds } = require('../lib/date-code');
const { toUploadUrl } = require('../middlewares/upload.middleware');

function normalizeCustomerType(raw) {
  const str = String(raw ?? 'BIASA').trim().toUpperCase();
  if (str === 'ECERAN' || str === 'BIASA') return 'BIASA';
  if (str === 'RESELLER') return 'RESELLER';
  return null;
}

const customerSchema = z
  .object({
    nama: z
      .string({ message: 'Nama pelanggan wajib diisi.' })
      .trim()
      .min(1, 'Nama pelanggan wajib diisi.')
      .max(191, 'Nama pelanggan maksimal 191 karakter.'),
    no_hp: z.string().nullable().optional(),
    noHp: z.string().nullable().optional(),
    no_whatsapp: z.string().nullable().optional(),
    alamat: z.string().nullable().optional(),
    catatan: z.string().nullable().optional(),
    tipe_pelanggan: z.string().optional(),
    tipePelanggan: z.string().optional(),
    jenis_pelanggan: z.string().optional(),
    batas_bon: z.any().optional(),
  })
  .transform((data, ctx) => {
    const rawType =
      data.tipe_pelanggan ?? data.tipePelanggan ?? data.jenis_pelanggan ?? 'BIASA';
    const tipePelanggan = normalizeCustomerType(rawType);
    if (!tipePelanggan) {
      ctx.addIssue({
        code: 'custom',
        path: ['tipe_pelanggan'],
        message: 'Tipe pelanggan harus ECERAN (BIASA) atau RESELLER.',
      });
      return z.NEVER;
    }

    const rawHp = data.no_hp ?? data.noHp ?? data.no_whatsapp ?? null;
    const noHp = typeof rawHp === 'string' && rawHp.trim() ? rawHp.trim() : null;

    const baseAlamat = typeof data.alamat === 'string' ? data.alamat.trim() : '';
    const catatan = typeof data.catatan === 'string' ? data.catatan.trim() : '';
    let alamat = baseAlamat || null;
    if (catatan) {
      alamat = alamat ? `${alamat} (${catatan})` : catatan;
    }

    return {
      nama: data.nama,
      no_hp: noHp,
      alamat,
      tipe_pelanggan: tipePelanggan,
    };
  });

const updateCustomerSchema = z
  .object({
    nama: z.string().trim().min(1, 'Nama pelanggan tidak boleh kosong.').optional(),
    no_hp: z.string().nullable().optional(),
    noHp: z.string().nullable().optional(),
    no_whatsapp: z.string().nullable().optional(),
    alamat: z.string().nullable().optional(),
    tipe_pelanggan: z.string().optional(),
    tipePelanggan: z.string().optional(),
    jenis_pelanggan: z.string().optional(),
    batas_bon: z.any().optional(),
  })
  .transform((data, ctx) => {
    const out = {};
    if (data.nama !== undefined) out.nama = data.nama;

    if (
      data.no_hp !== undefined ||
      data.noHp !== undefined ||
      data.no_whatsapp !== undefined
    ) {
      const rawHp = data.no_hp ?? data.noHp ?? data.no_whatsapp;
      out.noHp = typeof rawHp === 'string' && rawHp.trim() ? rawHp.trim() : null;
    }

    if (data.alamat !== undefined) {
      out.alamat =
        typeof data.alamat === 'string' && data.alamat.trim() ? data.alamat.trim() : null;
    }

    const rawType = data.tipe_pelanggan ?? data.tipePelanggan ?? data.jenis_pelanggan;
    if (rawType !== undefined) {
      const normalized = normalizeCustomerType(rawType);
      if (!normalized) {
        ctx.addIssue({
          code: 'custom',
          path: ['tipe_pelanggan'],
          message: 'Tipe pelanggan harus ECERAN (BIASA) atau RESELLER.',
        });
        return z.NEVER;
      }
      out.tipePelanggan = normalized;
    }

    return out;
  });

const debtPaymentSchema = z
  .object({
    transaction_id: z.any().optional(),
    transactionId: z.any().optional(),
    customer_id: z.any().optional(),
    customerId: z.any().optional(),
    jumlah_bayar: z.any().optional(),
    jumlahBayar: z.any().optional(),
    nominal: z.any().optional(),
    metode_bayar: z.string().optional(),
    metodeBayar: z.string().optional(),
    tanggal_bayar: z.any().optional(),
    tanggalBayar: z.any().optional(),
    catatan: z.string().optional(),
  })
  .transform((data, ctx) => {
    const rawTxId =
      data.transaction_id !== undefined ? data.transaction_id : data.transactionId;
    let transactionId = null;
    if (rawTxId !== undefined && rawTxId !== null && rawTxId !== '') {
      const parsedTx = normalizeNumericInput(rawTxId);
      if (!Number.isInteger(parsedTx) || parsedTx <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['transaction_id'],
          message: 'ID transaksi bon tidak valid.',
        });
        return z.NEVER;
      }
      transactionId = parsedTx;
    }

    const rawCustId =
      data.customer_id !== undefined ? data.customer_id : data.customerId;
    let customerId = null;
    if (rawCustId !== undefined && rawCustId !== null && rawCustId !== '') {
      const parsedCust = normalizeNumericInput(rawCustId);
      if (!Number.isInteger(parsedCust) || parsedCust <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['customer_id'],
          message: 'ID pelanggan tidak valid.',
        });
        return z.NEVER;
      }
      customerId = parsedCust;
    }

    const rawAmount = data.jumlah_bayar ?? data.jumlahBayar ?? data.nominal;
    const jumlahBayar = normalizeNumericInput(rawAmount);
    if (
      jumlahBayar === undefined ||
      jumlahBayar === null ||
      typeof jumlahBayar !== 'number' ||
      Number.isNaN(jumlahBayar) ||
      jumlahBayar <= 0
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['jumlah_bayar'],
        message: 'Jumlah pembayaran cicilan harus lebih besar dari Rp 0.',
      });
      return z.NEVER;
    }

    const metodeBayar = String(data.metode_bayar ?? data.metodeBayar ?? 'TUNAI')
      .trim()
      .toUpperCase();
    if (!['TUNAI', 'TRANSFER', 'QRIS'].includes(metodeBayar)) {
      ctx.addIssue({
        code: 'custom',
        path: ['metode_bayar'],
        message: 'Metode pembayaran cicilan hanya mendukung TUNAI, TRANSFER, atau QRIS.',
      });
      return z.NEVER;
    }

    const rawTanggal = data.tanggal_bayar ?? data.tanggalBayar;

    return {
      transaction_id: transactionId,
      customer_id: customerId,
      jumlah_bayar: Number(jumlahBayar.toFixed(2)),
      metode_bayar: metodeBayar,
      tanggal_bayar_raw: rawTanggal,
      catatan: typeof data.catatan === 'string' && data.catatan.trim() ? data.catatan.trim() : null,
    };
  });

function computeDueStatus(earliestDueDate, sisaBon, now = new Date()) {
  if (!sisaBon || sisaBon <= 0) {
    return { status_bon: 'TIDAK_ADA_BON', label_bon: 'Tidak ada bon', hari_tersisa: null };
  }
  if (!earliestDueDate) {
    return { status_bon: 'BELUM_LUNAS', label_bon: 'Belum lunas', hari_tersisa: null };
  }

  const todayStart = getLocalDayBounds(now).start;
  const dueDayStart = getLocalDayBounds(new Date(earliestDueDate)).start;
  const diffDays = Math.round((dueDayStart.getTime() - todayStart.getTime()) / 86400000);

  if (diffDays < 0) {
    return {
      status_bon: 'TERLAMBAT',
      label_bon: `Terlambat ${Math.abs(diffDays)} hari`,
      hari_tersisa: diffDays,
    };
  }
  if (diffDays === 0) {
    return { status_bon: 'HARI_INI', label_bon: 'Jatuh tempo hari ini', hari_tersisa: 0 };
  }
  if (diffDays === 1) {
    return { status_bon: 'BESOK', label_bon: 'Besok', hari_tersisa: 1 };
  }
  return {
    status_bon: 'BELUM_LUNAS',
    label_bon: `${diffDays} Hari Lagi`,
    hari_tersisa: diffDays,
  };
}

function formatCustomerWithDebt(customer) {
  const activeDebts = (customer.transactions || []).filter(
    (t) => t.status === 'TEMPO' && Number(t.sisaTagihan) > 0
  );

  const sisaBon = Number(
    activeDebts.reduce((acc, t) => acc + Number(t.sisaTagihan), 0).toFixed(2)
  );

  let earliestDue = null;
  for (const t of activeDebts) {
    if (t.jatuhTempo) {
      if (!earliestDue || new Date(t.jatuhTempo) < new Date(earliestDue)) {
        earliestDue = t.jatuhTempo;
      }
    }
  }

  const dueInfo = computeDueStatus(earliestDue, sisaBon);

  return {
    id: customer.id,
    nama: customer.nama,
    no_hp: customer.noHp,
    alamat: customer.alamat,
    tipe_pelanggan: customer.tipePelanggan,
    jenis_pelanggan: customer.tipePelanggan === 'RESELLER' ? 'RESELLER' : 'ECERAN',
    created_at: customer.createdAt,
    sisa_bon: sisaBon,
    jumlah_nota_tempo: activeDebts.length,
    jatuh_tempo_terdekat: earliestDue,
    status_bon: dueInfo.status_bon,
    label_bon: dueInfo.label_bon,
    hari_tersisa: dueInfo.hari_tersisa,
    nota_tempo_aktif: activeDebts.map((t) => ({
      id: t.id,
      no_nota: t.noNota,
      tanggal_transaksi: t.tanggalTransaksi,
      total_akhir: toNum(t.totalAkhir),
      sisa_tagihan: toNum(t.sisaTagihan),
      jatuh_tempo: t.jatuhTempo,
    })),
  };
}

async function listCustomers(req, res) {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const statusBonFilter =
    typeof req.query.status_bon === 'string'
      ? req.query.status_bon.trim().toUpperCase()
      : '';
  const tipeRaw = req.query.tipe_pelanggan;

  const where = {};
  if (tipeRaw && tipeRaw !== 'ALL') {
    const normalizedType = normalizeCustomerType(tipeRaw);
    if (normalizedType) {
      where.tipePelanggan = normalizedType;
    }
  }

  if (search) {
    where.OR = [
      { nama: { contains: search } },
      { noHp: { contains: search } },
      { transactions: { some: { noNota: { contains: search } } } },
    ];
  }

  const customers = await prisma.customer.findMany({
    where,
    orderBy: { nama: 'asc' },
    include: {
      transactions: {
        where: {
          status: 'TEMPO',
          sisaTagihan: { gt: 0 },
        },
        orderBy: { jatuhTempo: 'asc' },
      },
    },
  });

  let formatted = customers.map(formatCustomerWithDebt);

  if (statusBonFilter && statusBonFilter !== 'ALL' && statusBonFilter !== 'SEMUA') {
    if (statusBonFilter === 'ADA_BON') {
      formatted = formatted.filter((c) => c.sisa_bon > 0);
    } else if (statusBonFilter === 'JATUH_TEMPO') {
      formatted = formatted.filter((c) =>
        ['TERLAMBAT', 'HARI_INI', 'BESOK'].includes(c.status_bon)
      );
    } else if (statusBonFilter === 'TIDAK_ADA_BON') {
      formatted = formatted.filter((c) => c.sisa_bon <= 0);
    } else {
      formatted = formatted.filter((c) => c.status_bon === statusBonFilter);
    }
  }

  // Hitung kartu ringkasan keseluruhan pelanggan & bon aktif
  const [allCustomersCount, allActiveTempoTx] = await Promise.all([
    prisma.customer.count(),
    prisma.transaction.findMany({
      where: { status: 'TEMPO', sisaTagihan: { gt: 0 } },
      include: { customer: { select: { id: true, nama: true } } },
    }),
  ]);

  const now = new Date();
  const todayStart = getLocalDayBounds(now).start;
  let totalSisaBon = 0;
  let jatuhTempoBesokNominal = 0;
  let jatuhTempoSegeraNominal = 0;

  for (const t of allActiveTempoTx) {
    const sisa = Number(t.sisaTagihan);
    totalSisaBon += sisa;
    if (t.jatuhTempo) {
      const dueStart = getLocalDayBounds(new Date(t.jatuhTempo)).start;
      const diffDays = Math.round((dueStart.getTime() - todayStart.getTime()) / 86400000);
      if (diffDays === 1) {
        jatuhTempoBesokNominal += sisa;
      }
      if (diffDays <= 1) {
        jatuhTempoSegeraNominal += sisa;
      }
    }
  }

  const fetchAll = req.query.all === 'true' || req.query.all === '1';
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const total = formatted.length;
  const pagedItems = fetchAll
    ? formatted
    : formatted.slice((page - 1) * limit, page * limit);

  res.json({
    success: true,
    data: {
      items: pagedItems,
      summary: {
        total_sisa_bon: Number(totalSisaBon.toFixed(2)),
        jatuh_tempo_besok: Number(jatuhTempoBesokNominal.toFixed(2)),
        jatuh_tempo_segera: Number(jatuhTempoSegeraNominal.toFixed(2)),
        total_pelanggan: allCustomersCount,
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

async function getCustomerById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pelanggan');
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      transactions: {
        where: { status: { not: 'BATAL' } },
        orderBy: { tanggalTransaksi: 'desc' },
        include: {
          debtPayments: {
            orderBy: { tanggalBayar: 'desc' },
          },
        },
      },
    },
  });

  if (!customer) {
    throw new AppError(404, 'Data pelanggan tidak ditemukan.');
  }

  const baseFormatted = formatCustomerWithDebt(customer);

  res.json({
    success: true,
    data: {
      ...baseFormatted,
      riwayat_transaksi: customer.transactions.map((t) => ({
        id: t.id,
        no_nota: t.noNota,
        tanggal_transaksi: t.tanggalTransaksi,
        metode_bayar: t.metodeBayar,
        total_akhir: toNum(t.totalAkhir),
        sisa_tagihan: toNum(t.sisaTagihan),
        status: t.status,
        jatuh_tempo: t.jatuhTempo,
        debt_payments: t.debtPayments.map((dp) => ({
          id: dp.id,
          tanggal_bayar: dp.tanggalBayar,
          jumlah_bayar: toNum(dp.jumlahBayar),
          metode_bayar: dp.metodeBayar,
          bukti_bayar_url: dp.buktiBayarUrl,
        })),
      })),
    },
  });
}

async function createCustomer(req, res) {
  const parsed = customerSchema.parse(req.body || {});

  const created = await prisma.$transaction(async (tx) => {
    const cust = await tx.customer.create({
      data: {
        nama: parsed.nama,
        noHp: parsed.no_hp,
        alamat: parsed.alamat,
        tipePelanggan: parsed.tipe_pelanggan,
      },
      include: { transactions: true },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TAMBAH_PELANGGAN',
        detail: `Menambahkan pelanggan "${cust.nama}" (#${cust.id}, ${cust.tipePelanggan})`,
      },
    });

    return cust;
  });

  res.status(201).json({
    success: true,
    message: 'Pelanggan baru berhasil ditambahkan.',
    data: formatCustomerWithDebt(created),
  });
}

async function updateCustomer(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pelanggan');
  const parsed = updateCustomerSchema.parse(req.body || {});

  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'Data pelanggan tidak ditemukan.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const cust = await tx.customer.update({
      where: { id },
      data: parsed,
      include: {
        transactions: {
          where: { status: 'TEMPO', sisaTagihan: { gt: 0 } },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UBAH_PELANGGAN',
        detail: `Memperbarui data pelanggan "${cust.nama}" (#${cust.id})`,
      },
    });

    return cust;
  });

  res.json({
    success: true,
    message: 'Data pelanggan berhasil diperbarui.',
    data: formatCustomerWithDebt(updated),
  });
}

async function deleteCustomer(req, res) {
  const id = parseIdParam(req.params.id, 'ID Pelanggan');
  const existing = await prisma.customer.findUnique({
    where: { id },
    include: {
      _count: { select: { transactions: true } },
      transactions: {
        where: { status: 'TEMPO', sisaTagihan: { gt: 0 } },
        select: { id: true },
      },
    },
  });

  if (!existing) {
    throw new AppError(404, 'Data pelanggan tidak ditemukan.');
  }

  if (existing.transactions.length > 0) {
    throw new AppError(
      400,
      `Pelanggan "${existing.nama}" tidak dapat dihapus karena masih memiliki tagihan bon aktif.`
    );
  }

  if (existing._count.transactions > 0) {
    throw new AppError(
      400,
      `Pelanggan "${existing.nama}" tidak dapat dihapus karena sudah memiliki riwayat transaksi.`
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.customer.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'HAPUS_PELANGGAN',
        detail: `Menghapus data pelanggan "${existing.nama}" (#${id})`,
      },
    });
  });

  res.json({
    success: true,
    message: `Pelanggan "${existing.nama}" berhasil dihapus.`,
  });
}

async function listActiveDebts(req, res) {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;

  const where = {
    status: 'TEMPO',
    sisaTagihan: { gt: 0 },
  };

  if (customerId && Number.isInteger(customerId) && customerId > 0) {
    where.customerId = customerId;
  }

  if (search) {
    where.OR = [
      { noNota: { contains: search } },
      { customer: { nama: { contains: search } } },
    ];
  }

  const debts = await prisma.transaction.findMany({
    where,
    orderBy: [{ jatuhTempo: 'asc' }, { tanggalTransaksi: 'asc' }],
    include: {
      customer: true,
      debtPayments: {
        orderBy: { tanggalBayar: 'desc' },
      },
    },
  });

  res.json({
    success: true,
    data: debts.map((t) => {
      const sisa = toNum(t.sisaTagihan);
      const dueInfo = computeDueStatus(t.jatuhTempo, sisa);
      return {
        id: t.id,
        no_nota: t.noNota,
        tanggal_transaksi: t.tanggalTransaksi,
        customer_id: t.customerId,
        customer: t.customer
          ? {
              id: t.customer.id,
              nama: t.customer.nama,
              no_hp: t.customer.noHp,
              tipe_pelanggan: t.customer.tipePelanggan,
            }
          : null,
        total_akhir: toNum(t.totalAkhir),
        sisa_tagihan: sisa,
        jatuh_tempo: t.jatuhTempo,
        status: t.status,
        status_jatuh_tempo: dueInfo.status_bon,
        label_jatuh_tempo: dueInfo.label_bon,
        hari_tersisa: dueInfo.hari_tersisa,
        debt_payments: t.debtPayments.map((dp) => ({
          id: dp.id,
          tanggal_bayar: dp.tanggalBayar,
          jumlah_bayar: toNum(dp.jumlahBayar),
          metode_bayar: dp.metodeBayar,
          bukti_bayar_url: dp.buktiBayarUrl,
        })),
      };
    }),
  });
}

async function listDebtPayments(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const paramCustomerId = req.params.id
    ? parseIdParam(req.params.id, 'ID Pelanggan')
    : null;
  const queryCustomerId = req.query.customer_id ? Number(req.query.customer_id) : null;
  const customerId = paramCustomerId || queryCustomerId;
  const transactionId = req.query.transaction_id
    ? Number(req.query.transaction_id)
    : null;
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  const where = {};
  if (transactionId && Number.isInteger(transactionId) && transactionId > 0) {
    where.transactionId = transactionId;
  }
  if (customerId && Number.isInteger(customerId) && customerId > 0) {
    where.transaction = { ...(where.transaction || {}), customerId };
  }
  if (search) {
    where.OR = [
      { transaction: { noNota: { contains: search } } },
      { transaction: { customer: { nama: { contains: search } } } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.debtPayment.count({ where }),
    prisma.debtPayment.findMany({
      where,
      orderBy: { tanggalBayar: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, nama: true, username: true } },
        transaction: {
          include: {
            customer: { select: { id: true, nama: true, noHp: true } },
          },
        },
      },
    }),
  ]);

  res.json({
    success: true,
    data: {
      items: rows.map((dp) => ({
        id: dp.id,
        transaction_id: dp.transactionId,
        no_nota: dp.transaction ? dp.transaction.noNota : null,
        customer: dp.transaction?.customer
          ? {
              id: dp.transaction.customer.id,
              nama: dp.transaction.customer.nama,
              no_hp: dp.transaction.customer.noHp,
            }
          : null,
        user_id: dp.userId,
        dicatat_oleh: dp.user ? dp.user.nama : null,
        tanggal_bayar: dp.tanggalBayar,
        jumlah_bayar: toNum(dp.jumlahBayar),
        metode_bayar: dp.metodeBayar,
        bukti_bayar_url: dp.buktiBayarUrl,
        sisa_tagihan_nota: dp.transaction ? toNum(dp.transaction.sisaTagihan) : null,
        status_nota: dp.transaction ? dp.transaction.status : null,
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

async function createDebtPayment(req, res) {
  const parsed = debtPaymentSchema.parse(req.body || {});
  const paramCustomerId = req.params.id
    ? parseIdParam(req.params.id, 'ID Pelanggan')
    : null;
  const targetCustomerId = paramCustomerId || parsed.customer_id;
  const targetTransactionId = parsed.transaction_id;

  if (!targetTransactionId && !targetCustomerId) {
    throw new AppError(
      400,
      'Pilih nota tempo (transaction_id) atau pelanggan (customer_id) yang membayar cicilan.'
    );
  }

  const tanggalBayar = parsed.tanggal_bayar_raw
    ? parseFlexibleDate(parsed.tanggal_bayar_raw, 'Tanggal pembayaran cicilan')
    : new Date();

  const uploadedProofUrl = req.file ? toUploadUrl('payments', req.file.filename) : null;

  const result = await prisma.$transaction(async (tx) => {
    let targetTransactions = [];

    if (targetTransactionId) {
      const singleTx = await tx.transaction.findUnique({
        where: { id: targetTransactionId },
        include: { customer: true },
      });
      if (!singleTx) {
        throw new AppError(404, 'Nota transaksi bon tidak ditemukan.');
      }
      if (singleTx.status === 'BATAL') {
        throw new AppError(400, 'Nota transaksi ini sudah dibatalkan.');
      }
      if (Number(singleTx.sisaTagihan) <= 0 || singleTx.status === 'LUNAS') {
        throw new AppError(400, `Nota ${singleTx.noNota} sudah berstatus LUNAS.`);
      }
      targetTransactions = [singleTx];
    } else {
      const customer = await tx.customer.findUnique({
        where: { id: targetCustomerId },
      });
      if (!customer) {
        throw new AppError(404, 'Data pelanggan tidak ditemukan.');
      }
      targetTransactions = await tx.transaction.findMany({
        where: {
          customerId: targetCustomerId,
          status: 'TEMPO',
          sisaTagihan: { gt: 0 },
        },
        orderBy: [{ jatuhTempo: 'asc' }, { tanggalTransaksi: 'asc' }],
        include: { customer: true },
      });
      if (targetTransactions.length === 0) {
        throw new AppError(
          400,
          `Pelanggan "${customer.nama}" tidak memiliki sisa tagihan bon aktif.`
        );
      }
    }

    const totalSisaTagihan = Number(
      targetTransactions.reduce((acc, t) => acc + Number(t.sisaTagihan), 0).toFixed(2)
    );

    if (parsed.jumlah_bayar - totalSisaTagihan > 0.009) {
      throw new AppError(
        400,
        `Jumlah pembayaran (Rp ${parsed.jumlah_bayar.toLocaleString('id-ID')}) melebihi sisa tagihan saat ini (Rp ${totalSisaTagihan.toLocaleString('id-ID')}).`
      );
    }

    let remainingToAllocate = parsed.jumlah_bayar;
    const createdPayments = [];
    const updatedTransactions = [];

    for (const tempoTx of targetTransactions) {
      if (remainingToAllocate <= 0) break;

      const currentSisa = Number(tempoTx.sisaTagihan);
      const payNow = Number(Math.min(currentSisa, remainingToAllocate).toFixed(2));
      const nextSisa = Number((currentSisa - payNow).toFixed(2));
      const nextStatus = nextSisa <= 0 ? 'LUNAS' : 'TEMPO';

      const paymentRecord = await tx.debtPayment.create({
        data: {
          transactionId: tempoTx.id,
          userId: req.user.id,
          tanggalBayar,
          jumlahBayar: toDecStr(payNow, 2),
          metodeBayar: parsed.metode_bayar,
          buktiBayarUrl: uploadedProofUrl,
        },
      });

      const updatedTx = await tx.transaction.update({
        where: { id: tempoTx.id },
        data: {
          sisaTagihan: toDecStr(nextSisa, 2),
          status: nextStatus,
        },
      });

      createdPayments.push({
        id: paymentRecord.id,
        transaction_id: tempoTx.id,
        no_nota: tempoTx.noNota,
        tanggal_bayar: paymentRecord.tanggalBayar,
        jumlah_bayar: toNum(paymentRecord.jumlahBayar),
        metode_bayar: paymentRecord.metodeBayar,
        bukti_bayar_url: paymentRecord.buktiBayarUrl,
        sisa_tagihan_setelah: toNum(updatedTx.sisaTagihan),
        status_nota_setelah: updatedTx.status,
      });

      updatedTransactions.push({
        id: updatedTx.id,
        no_nota: updatedTx.noNota,
        sisa_tagihan: toNum(updatedTx.sisaTagihan),
        status: updatedTx.status,
      });

      remainingToAllocate = Number((remainingToAllocate - payNow).toFixed(2));
    }

    const customerName = targetTransactions[0]?.customer?.nama || 'Pelanggan';
    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TERIMA_CICILAN_BON',
        detail: `Menerima pembayaran cicilan bon ${customerName} sebesar Rp ${parsed.jumlah_bayar.toLocaleString('id-ID')} (${parsed.metode_bayar})${parsed.catatan ? ` — ${parsed.catatan}` : ''}`,
      },
    });

    return {
      jumlah_dibayar: parsed.jumlah_bayar,
      sisa_bon_sebelumnya: totalSisaTagihan,
      sisa_bon_setelahnya: Number((totalSisaTagihan - parsed.jumlah_bayar).toFixed(2)),
      payments: createdPayments,
      transactions: updatedTransactions,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Pembayaran cicilan bon berhasil dicatat.',
    data: result,
  });
}

module.exports = {
  computeDueStatus,
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  listActiveDebts,
  listDebtPayments,
  createDebtPayment,
};
