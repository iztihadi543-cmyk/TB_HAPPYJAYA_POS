const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const {
  normalizeNumericInput,
  parseIdParam,
  toNum,
  toDecStr,
} = require('../lib/validators');
const { toUploadUrl } = require('../middlewares/upload.middleware');
const { resolvePeriodRange } = require('../lib/date-code');

const openShiftSchema = z
  .object({
    modal_awal: z.any().optional(),
    modalAwal: z.any().optional(),
  })
  .transform((data, ctx) => {
    const raw = data.modal_awal !== undefined ? data.modal_awal : data.modalAwal;
    const parsed = normalizeNumericInput(raw);
    if (parsed === undefined || parsed === null || typeof parsed !== 'number' || Number.isNaN(parsed)) {
      ctx.addIssue({
        code: 'custom',
        path: ['modal_awal'],
        message: 'Modal awal laci wajib diisi berupa angka.',
      });
      return z.NEVER;
    }
    if (parsed < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['modal_awal'],
        message: 'Modal awal laci tidak boleh kurang dari 0.',
      });
      return z.NEVER;
    }
    return { modal_awal: Number(parsed.toFixed(2)) };
  });

const createExpenseSchema = z
  .object({
    nominal: z.any().optional(),
    jumlah: z.any().optional(),
    keterangan: z.string().optional(),
    alasan: z.string().optional(),
    kategori: z.string().optional(),
  })
  .transform((data, ctx) => {
    const rawNominal = data.nominal !== undefined ? data.nominal : data.jumlah;
    const parsedNominal = normalizeNumericInput(rawNominal);
    if (
      parsedNominal === undefined ||
      parsedNominal === null ||
      typeof parsedNominal !== 'number' ||
      Number.isNaN(parsedNominal)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['nominal'],
        message: 'Nominal pengeluaran laci wajib diisi berupa angka.',
      });
      return z.NEVER;
    }
    if (parsedNominal <= 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['nominal'],
        message: 'Nominal pengeluaran laci harus lebih dari Rp 0.',
      });
      return z.NEVER;
    }

    const baseReason = (data.keterangan ?? data.alasan ?? '').trim();
    if (!baseReason) {
      ctx.addIssue({
        code: 'custom',
        path: ['keterangan'],
        message: 'Alasan / keterangan pengeluaran laci wajib diisi.',
      });
      return z.NEVER;
    }

    const kategori = (data.kategori ?? '').trim();
    return {
      nominal: Number(parsedNominal.toFixed(2)),
      keterangan: baseReason,
      kategori: kategori || null,
    };
  });

const closeShiftSchema = z
  .object({
    uang_fisik_laci: z.any().optional(),
    uangFisikLaci: z.any().optional(),
    catatan_selisih: z.string().nullable().optional(),
    catatanSelisih: z.string().nullable().optional(),
    catatan: z.string().nullable().optional(),
  })
  .transform((data, ctx) => {
    const rawFisik =
      data.uang_fisik_laci !== undefined ? data.uang_fisik_laci : data.uangFisikLaci;
    const parsedFisik = normalizeNumericInput(rawFisik);
    if (
      parsedFisik === undefined ||
      parsedFisik === null ||
      typeof parsedFisik !== 'number' ||
      Number.isNaN(parsedFisik)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['uang_fisik_laci'],
        message: 'Uang tunai fisik di laci wajib diisi berupa angka.',
      });
      return z.NEVER;
    }
    if (parsedFisik < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['uang_fisik_laci'],
        message: 'Uang tunai fisik di laci tidak boleh negatif.',
      });
      return z.NEVER;
    }

    const rawNote = data.catatan_selisih ?? data.catatanSelisih ?? data.catatan ?? null;
    const catatan_selisih = typeof rawNote === 'string' && rawNote.trim() ? rawNote.trim() : null;

    return {
      uang_fisik_laci: Number(parsedFisik.toFixed(2)),
      catatan_selisih,
    };
  });

/**
 * Hitung ringkasan shift lengkap:
 * Target Uang Laci = Modal Awal + Penjualan Tunai - Pengeluaran Laci
 */
async function buildShiftResponse(db, shift) {
  if (!shift) return null;

  const expenses =
    shift.expenses ||
    (await db.cashExpense.findMany({
      where: { shiftId: shift.id },
      orderBy: { createdAt: 'desc' },
    }));

  const expensesSum = expenses.reduce((acc, item) => acc + Number(item.nominal), 0);

  const txWindowWhere = {
    tanggalTransaksi: {
      gte: shift.waktuBuka,
      ...(shift.waktuTutup ? { lte: shift.waktuTutup } : {}),
    },
  };

  const [allWindowTxCount, groupedActiveTx] = await Promise.all([
    db.transaction.count({ where: txWindowWhere }),
    db.transaction.groupBy({
      by: ['metodeBayar'],
      where: {
        ...txWindowWhere,
        status: { not: 'BATAL' },
      },
      _sum: { totalAkhir: true },
      _count: { _all: true },
    }),
  ]);

  let tunaiFromTx = 0;
  let transferQrisFromTx = 0;
  let tempoFromTx = 0;
  let jumlahNota = 0;

  for (const row of groupedActiveTx) {
    const sum = Number(row._sum.totalAkhir || 0);
    jumlahNota += row._count._all;
    if (row.metodeBayar === 'TUNAI') {
      tunaiFromTx += sum;
    } else if (row.metodeBayar === 'TRANSFER' || row.metodeBayar === 'QRIS') {
      transferQrisFromTx += sum;
    } else if (row.metodeBayar === 'TEMPO') {
      tempoFromTx += sum;
    }
  }

  const modalAwal = Number(Number(shift.modalAwal).toFixed(2));
  const totalPenjualanTunai = Number(
    (allWindowTxCount > 0 ? tunaiFromTx : Number(shift.totalPenjualanTunai)).toFixed(2)
  );
  const totalPengeluaranLaci = Number(
    (expenses.length > 0 || shift.status === 'BUKA'
      ? expensesSum
      : Number(shift.totalPengeluaranLaci)).toFixed(2)
  );
  const targetUangLaci = Number(
    (modalAwal + totalPenjualanTunai - totalPengeluaranLaci).toFixed(2)
  );

  return {
    id: shift.id,
    user_id: shift.userId,
    kasir: shift.user
      ? {
          id: shift.user.id,
          nama: shift.user.nama,
          username: shift.user.username,
        }
      : undefined,
    waktu_buka: shift.waktuBuka,
    waktu_tutup: shift.waktuTutup,
    status: shift.status,
    modal_awal: modalAwal,
    total_penjualan_tunai: totalPenjualanTunai,
    total_pengeluaran_laci: totalPengeluaranLaci,
    target_uang_laci: targetUangLaci,
    uang_fisik_laci: toNum(shift.uangFisikLaci),
    selisih: toNum(shift.selisih),
    catatan_selisih: shift.catatanSelisih,
    perhitungan_laci: {
      modal_awal: modalAwal,
      penjualan_tunai: totalPenjualanTunai,
      pengeluaran_laci: totalPengeluaranLaci,
      target_uang_laci: targetUangLaci,
    },
    ringkasan_penjualan: {
      jumlah_nota: jumlahNota,
      penjualan_tunai: Number(totalPenjualanTunai.toFixed(2)),
      transfer_qris: Number(transferQrisFromTx.toFixed(2)),
      bon_tempo: Number(tempoFromTx.toFixed(2)),
      total_penjualan: Number(
        (totalPenjualanTunai + transferQrisFromTx + tempoFromTx).toFixed(2)
      ),
    },
    cash_expenses: expenses.map((e) => ({
      id: e.id,
      shift_id: e.shiftId,
      user_id: e.userId,
      keterangan: e.keterangan,
      nominal: toNum(e.nominal),
      created_at: e.createdAt,
    })),
  };
}

async function findActiveShiftWithRelations(db = prisma) {
  const shift = await db.cashierShift.findFirst({
    where: { status: 'BUKA' },
    orderBy: { waktuBuka: 'desc' },
    include: {
      user: { select: { id: true, nama: true, username: true } },
      expenses: { orderBy: { createdAt: 'desc' } },
    },
  });
  return buildShiftResponse(db, shift);
}

async function getActiveShift(_req, res) {
  const activeShift = await findActiveShiftWithRelations(prisma);
  res.json({
    success: true,
    data: activeShift,
  });
}

async function listShifts(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
  const month = req.query.month ? Number(req.query.month) : undefined;
  const year = req.query.year ? Number(req.query.year) : undefined;

  const where = {};
  if (status === 'BUKA' || status === 'TUTUP') {
    where.status = status;
  }
  if (
    req.query.start_date ||
    req.query.end_date ||
    req.query.date ||
    req.query.period
  ) {
    const { start, end } = resolvePeriodRange(req.query);
    where.waktuBuka = {
      gte: start,
      lte: end,
    };
  } else if (year && !Number.isNaN(year)) {
    const startMonth = month && month >= 1 && month <= 12 ? month - 1 : 0;
    const endMonth = month && month >= 1 && month <= 12 ? month : 12;
    where.waktuBuka = {
      gte: new Date(year, startMonth, 1, 0, 0, 0, 0),
      lt: new Date(year, endMonth, 1, 0, 0, 0, 0),
    };
  }

  const [total, shifts, summaryClosed, activeCount] = await Promise.all([
    prisma.cashierShift.count({ where }),
    prisma.cashierShift.findMany({
      where,
      orderBy: { waktuBuka: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: { id: true, nama: true, username: true } },
        expenses: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.cashierShift.aggregate({
      where: { ...where, status: 'TUTUP' },
      _count: { _all: true },
      _sum: { selisih: true },
    }),
    prisma.cashierShift.count({ where: { status: 'BUKA' } }),
  ]);

  const formattedShifts = await Promise.all(
    shifts.map((shift) => buildShiftResponse(prisma, shift))
  );

  res.json({
    success: true,
    data: {
      items: formattedShifts,
      summary: {
        shift_selesai: summaryClosed._count._all,
        shift_aktif: activeCount,
        total_selisih: Number(Number(summaryClosed._sum.selisih || 0).toFixed(2)),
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

async function getShiftById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Shift');
  const shift = await prisma.cashierShift.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, nama: true, username: true } },
      expenses: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!shift) {
    throw new AppError(404, 'Data shift kasir tidak ditemukan.');
  }

  const formatted = await buildShiftResponse(prisma, shift);
  res.json({
    success: true,
    data: formatted,
  });
}

async function openShift(req, res) {
  const { modal_awal } = openShiftSchema.parse(req.body || {});

  const created = await prisma.$transaction(async (tx) => {
    const existingOpen = await tx.cashierShift.findFirst({
      where: { status: 'BUKA' },
    });

    if (existingOpen) {
      throw new AppError(
        409,
        'Masih ada shift kasir yang sedang aktif. Tutup shift aktif terlebih dahulu sebelum membuka shift baru.'
      );
    }

    const newShift = await tx.cashierShift.create({
      data: {
        userId: req.user.id,
        modalAwal: toDecStr(modal_awal, 2),
        totalPenjualanTunai: '0.00',
        totalPengeluaranLaci: '0.00',
        status: 'BUKA',
      },
      include: {
        user: { select: { id: true, nama: true, username: true } },
        expenses: true,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'BUKA_SHIFT',
        detail: `Membuka shift kasir #${newShift.id} dengan modal awal Rp ${modal_awal.toLocaleString('id-ID')}`,
      },
    });

    return buildShiftResponse(tx, newShift);
  });

  res.status(201).json({
    success: true,
    message: 'Shift kasir berhasil dibuka.',
    data: created,
  });
}

async function addCashExpense(req, res) {
  const parsed = createExpenseSchema.parse(req.body || {});
  const targetShiftId = req.params.id ? parseIdParam(req.params.id, 'ID Shift') : null;
  const uploadedProofUrl = req.file ? toUploadUrl('payments', req.file.filename) : null;

  const result = await prisma.$transaction(async (tx) => {
    const activeShift = targetShiftId
      ? await tx.cashierShift.findUnique({ where: { id: targetShiftId } })
      : await tx.cashierShift.findFirst({
          where: { status: 'BUKA' },
          orderBy: { waktuBuka: 'desc' },
        });

    if (!activeShift) {
      throw new AppError(
        400,
        'Belum ada shift kasir yang dibuka. Buka shift kasir terlebih dahulu.'
      );
    }

    if (activeShift.status !== 'BUKA') {
      throw new AppError(
        400,
        'Tidak dapat mencatat pengeluaran karena shift kasir tersebut sudah ditutup.'
      );
    }

    let formattedKeterangan = parsed.kategori
      ? `[${parsed.kategori}] ${parsed.keterangan}`
      : parsed.keterangan;

    if (uploadedProofUrl) {
      const withProof = `${formattedKeterangan} (Bukti: ${uploadedProofUrl})`;
      formattedKeterangan = withProof.slice(0, 191);
    } else {
      formattedKeterangan = formattedKeterangan.slice(0, 191);
    }

    const expense = await tx.cashExpense.create({
      data: {
        shiftId: activeShift.id,
        userId: req.user.id,
        keterangan: formattedKeterangan,
        nominal: toDecStr(parsed.nominal, 2),
      },
    });

    const aggExpenses = await tx.cashExpense.aggregate({
      where: { shiftId: activeShift.id },
      _sum: { nominal: true },
    });
    const newTotalExpenses = Number(aggExpenses._sum.nominal || 0);

    const updatedShift = await tx.cashierShift.update({
      where: { id: activeShift.id },
      data: {
        totalPengeluaranLaci: toDecStr(newTotalExpenses, 2),
      },
      include: {
        user: { select: { id: true, nama: true, username: true } },
        expenses: { orderBy: { createdAt: 'desc' } },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'CATAT_PENGELUARAN_LACI',
        detail: `Pengeluaran laci shift #${activeShift.id} sebesar Rp ${parsed.nominal.toLocaleString('id-ID')}: ${formattedKeterangan}`,
      },
    });

    const shiftSummary = await buildShiftResponse(tx, updatedShift);

    return {
      expense: {
        id: expense.id,
        shift_id: expense.shiftId,
        user_id: expense.userId,
        keterangan: expense.keterangan,
        nominal: toNum(expense.nominal),
        bukti_url: uploadedProofUrl,
        created_at: expense.createdAt,
      },
      shift: shiftSummary,
    };
  });

  res.status(201).json({
    success: true,
    message: 'Pengeluaran laci berhasil dicatat.',
    data: result,
  });
}

async function closeShift(req, res) {
  const { uang_fisik_laci, catatan_selisih } = closeShiftSchema.parse(req.body || {});
  const targetShiftId = req.params.id ? parseIdParam(req.params.id, 'ID Shift') : null;

  const closedShift = await prisma.$transaction(async (tx) => {
    const shift = targetShiftId
      ? await tx.cashierShift.findUnique({
          where: { id: targetShiftId },
          include: {
            user: { select: { id: true, nama: true, username: true } },
            expenses: { orderBy: { createdAt: 'desc' } },
          },
        })
      : await tx.cashierShift.findFirst({
          where: { status: 'BUKA' },
          orderBy: { waktuBuka: 'desc' },
          include: {
            user: { select: { id: true, nama: true, username: true } },
            expenses: { orderBy: { createdAt: 'desc' } },
          },
        });

    if (!shift) {
      throw new AppError(400, 'Tidak ada shift kasir aktif untuk ditutup.');
    }

    if (shift.status !== 'BUKA') {
      throw new AppError(400, 'Shift kasir ini sudah ditutup sebelumnya.');
    }

    const currentSummary = await buildShiftResponse(tx, shift);
    const targetUangLaci = currentSummary.target_uang_laci;
    const selisih = Number((uang_fisik_laci - targetUangLaci).toFixed(2));

    if (Math.abs(selisih) >= 0.01 && !catatan_selisih) {
      throw new AppError(
        400,
        'Catatan selisih wajib diisi karena uang fisik di laci tidak sama dengan target uang laci.'
      );
    }

    const waktuTutup = new Date();
    const updated = await tx.cashierShift.update({
      where: { id: shift.id },
      data: {
        waktuTutup,
        totalPenjualanTunai: toDecStr(currentSummary.total_penjualan_tunai, 2),
        totalPengeluaranLaci: toDecStr(currentSummary.total_pengeluaran_laci, 2),
        uangFisikLaci: toDecStr(uang_fisik_laci, 2),
        selisih: toDecStr(selisih, 2),
        catatanSelisih: catatan_selisih,
        status: 'TUTUP',
      },
      include: {
        user: { select: { id: true, nama: true, username: true } },
        expenses: { orderBy: { createdAt: 'desc' } },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TUTUP_SHIFT',
        detail: `Menutup shift #${shift.id}. Target: Rp ${targetUangLaci.toLocaleString('id-ID')}, Fisik: Rp ${uang_fisik_laci.toLocaleString('id-ID')}, Selisih: Rp ${selisih.toLocaleString('id-ID')}${catatan_selisih ? ` (${catatan_selisih})` : ''}`,
      },
    });

    return buildShiftResponse(tx, updated);
  });

  res.json({
    success: true,
    message: 'Shift kasir berhasil ditutup.',
    data: closedShift,
  });
}

module.exports = {
  buildShiftResponse,
  findActiveShiftWithRelations,
  getActiveShift,
  listShifts,
  getShiftById,
  openShift,
  addCashExpense,
  closeShift,
};
