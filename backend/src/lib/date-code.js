const { AppError } = require('./errors');

/**
 * Parse string tanggal fleksibel: ISO / YYYY-MM-DD / DD/MM/YYYY.
 */
function parseFlexibleDate(raw, fieldLabel = 'Tanggal') {
  if (!raw) return null;
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      throw new AppError(400, `${fieldLabel} tidak valid.`);
    }
    return raw;
  }

  const str = String(raw).trim();
  if (!str) return null;

  // Format DD/MM/YYYY
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const dt = new Date(year, month - 1, day, 23, 59, 59, 999);
    if (
      dt.getFullYear() !== year ||
      dt.getMonth() !== month - 1 ||
      dt.getDate() !== day
    ) {
      throw new AppError(400, `${fieldLabel} tidak valid.`);
    }
    return dt;
  }

  // Format YYYY-MM-DD
  const ymdMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    const dt = new Date(year, month - 1, day, 23, 59, 59, 999);
    if (
      dt.getFullYear() !== year ||
      dt.getMonth() !== month - 1 ||
      dt.getDate() !== day
    ) {
      throw new AppError(400, `${fieldLabel} tidak valid.`);
    }
    return dt;
  }

  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(400, `${fieldLabel} tidak valid.`);
  }
  return parsed;
}

function getLocalDayBounds(dateObj = new Date()) {
  const start = new Date(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate(),
    0,
    0,
    0,
    0
  );
  const end = new Date(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate(),
    23,
    59,
    59,
    999
  );
  return { start, end };
}

function parseYmdBounds(ymdStr, label = 'Tanggal') {
  const str = String(ymdStr).trim();
  const ymdMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    return {
      start: new Date(year, month - 1, day, 0, 0, 0, 0),
      end: new Date(year, month - 1, day, 23, 59, 59, 999),
    };
  }
  const dt = parseFlexibleDate(str, label);
  return getLocalDayBounds(dt);
}

/**
 * Resolusi rentang waktu fleksibel untuk laporan & filter daftar.
 */
function resolvePeriodRange(query = {}, { defaultMode = 'today' } = {}) {
  const now = new Date();

  if (query.start_date || query.end_date) {
    const startBounds = query.start_date
      ? parseYmdBounds(query.start_date, 'Tanggal mulai')
      : getLocalDayBounds(now);
    const endBounds = query.end_date
      ? parseYmdBounds(query.end_date, 'Tanggal akhir')
      : startBounds;

    if (endBounds.end < startBounds.start) {
      throw new AppError(400, 'Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');
    }
    return {
      start: startBounds.start,
      end: endBounds.end,
      mode: 'custom',
    };
  }

  if (query.date) {
    const bounds = parseYmdBounds(query.date, 'Tanggal');
    return {
      start: bounds.start,
      end: bounds.end,
      mode: 'date',
    };
  }

  if (query.month !== undefined || query.year !== undefined) {
    const year = query.year ? Number(query.year) : now.getFullYear();
    const month = query.month ? Number(query.month) : undefined;
    if (Number.isNaN(year) || year < 2000 || year > 2100) {
      throw new AppError(400, 'Filter tahun tidak valid.');
    }
    if (month !== undefined) {
      if (Number.isNaN(month) || month < 1 || month > 12) {
        throw new AppError(400, 'Filter bulan harus antara 1 sampai 12.');
      }
      const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
      const end = new Date(year, month, 0, 23, 59, 59, 999);
      return { start, end, mode: 'month', month, year };
    }
    return {
      start: new Date(year, 0, 1, 0, 0, 0, 0),
      end: new Date(year, 11, 31, 23, 59, 59, 999),
      mode: 'year',
      year,
    };
  }

  const period = String(query.period || defaultMode).toLowerCase();
  if (period === 'yesterday' || period === 'kemarin') {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const { start, end } = getLocalDayBounds(yesterday);
    return { start, end, mode: 'yesterday' };
  }

  if (period === '7d' || period === '7_days' || period === 'week') {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
    return { start, end, mode: '7d' };
  }

  if (period === 'month' || period === 'bulan_ini') {
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, month, 0, 23, 59, 59, 999);
    return { start, end, mode: 'month', month, year };
  }

  const { start, end } = getLocalDayBounds(now);
  return { start, end, mode: 'today' };
}

function formatCodeDatePart(date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

/**
 * Buat nomor urut otomatis berbasis tanggal lokal, contoh:
 * NT-261229-001 atau PO-261229-001
 */
async function generateDailyCode(tx, { model, field, prefix, date = new Date() }) {
  const datePart = formatCodeDatePart(date);
  const fullPrefix = `${prefix}-${datePart}-`;

  const latest = await tx[model].findFirst({
    where: {
      [field]: {
        startsWith: fullPrefix,
      },
    },
    orderBy: {
      [field]: 'desc',
    },
    select: {
      [field]: true,
    },
  });

  let nextSeq = 1;
  if (latest && latest[field]) {
    const tail = String(latest[field]).slice(fullPrefix.length);
    const parsedSeq = parseInt(tail, 10);
    if (!Number.isNaN(parsedSeq) && parsedSeq >= 1) {
      nextSeq = parsedSeq + 1;
    }
  }

  return `${fullPrefix}${String(nextSeq).padStart(3, '0')}`;
}

/**
 * Resolusi satuan transaksi / PO / retur terhadap satuan_dasar & product_units.
 */
function resolveUnitConversion(product, requestedUnitName) {
  const baseUnit = product.satuanDasar;
  const trimmedReq =
    typeof requestedUnitName === 'string' && requestedUnitName.trim()
      ? requestedUnitName.trim()
      : baseUnit;

  if (trimmedReq.toLowerCase() === baseUnit.toLowerCase()) {
    return {
      namaSatuan: baseUnit,
      nilaiKonversi: 1,
      matchedUnit: null,
      isBaseUnit: true,
    };
  }

  const units = product.units || [];
  const matched = units.find(
    (u) => u.namaSatuan.trim().toLowerCase() === trimmedReq.toLowerCase()
  );

  if (!matched) {
    throw new AppError(
      400,
      `Satuan "${trimmedReq}" tidak terdaftar pada barang "${product.nama}" (satuan dasar: ${baseUnit}).`
    );
  }

  return {
    namaSatuan: matched.namaSatuan,
    nilaiKonversi: Number(matched.nilaiKonversi),
    matchedUnit: matched,
    isBaseUnit: false,
  };
}

module.exports = {
  parseFlexibleDate,
  getLocalDayBounds,
  resolvePeriodRange,
  formatCodeDatePart,
  generateDailyCode,
  resolveUnitConversion,
};
