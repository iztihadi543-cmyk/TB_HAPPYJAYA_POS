const { z } = require('zod');
const { AppError } = require('./errors');

/**
 * Normalisasi input angka / desimal (mendukung format Indonesia "0,5" maupun "0.5" / number).
 */
function normalizeNumericInput(val) {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed === '') return undefined;
    const normalized = /^-?\d+,\d+$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed;
    const parsed = Number(normalized);
    return Number.isNaN(parsed) ? val : parsed;
  }
  return val;
}

function normalizeNullableNumericInput(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  return normalizeNumericInput(val);
}

const zDecimal = (fieldLabel, { min = 0 } = {}) =>
  z.preprocess(
    normalizeNumericInput,
    z
      .number({
        message: `${fieldLabel} wajib diisi berupa angka yang valid.`,
      })
      .finite(`${fieldLabel} harus berupa angka yang valid.`)
      .min(min, `${fieldLabel} minimal ${min}.`)
  );

const zOptionalDecimal = (fieldLabel, { min = 0, defaultValue } = {}) => {
  let schema = z.preprocess(
    normalizeNumericInput,
    z
      .number({
        message: `${fieldLabel} harus berupa angka yang valid.`,
      })
      .finite(`${fieldLabel} harus berupa angka yang valid.`)
      .min(min, `${fieldLabel} minimal ${min}.`)
      .optional()
  );
  if (defaultValue !== undefined) {
    schema = schema.transform((v) => (v === undefined ? defaultValue : v));
  }
  return schema;
};

const zNullableDecimal = (fieldLabel, { min = 0 } = {}) =>
  z.preprocess(
    normalizeNullableNumericInput,
    z
      .number({
        message: `${fieldLabel} harus berupa angka yang valid.`,
      })
      .finite(`${fieldLabel} harus berupa angka yang valid.`)
      .min(min, `${fieldLabel} minimal ${min}.`)
      .nullable()
      .optional()
  );

const zPositiveInt = (fieldLabel) =>
  z.preprocess(
    normalizeNumericInput,
    z
      .number({
        message: `${fieldLabel} wajib berupa angka bulat.`,
      })
      .int(`${fieldLabel} harus berupa angka bulat.`)
      .positive(`${fieldLabel} tidak valid.`)
  );

/**
 * Parsing parameter ID dari URL (:id).
 */
function parseIdParam(rawId, label = 'ID') {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(400, `${label} tidak valid.`);
  }
  return id;
}

/**
 * Konversi Prisma.Decimal / number ke JS Number bersih (null tetap null).
 */
function toNum(val) {
  if (val === null || val === undefined) return null;
  return Number(val);
}

/**
 * Format angka ke string fixed decimal untuk penyimpanan Prisma Decimal akurat.
 */
function toDecStr(val, scale = 2) {
  return Number(val).toFixed(scale);
}

/**
 * Parse JSON array apabila dikirim sebagai string via multipart/form-data.
 */
function preprocessJsonArray(val) {
  if (val === undefined || val === null || val === '') return undefined;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return parsed;
    } catch {
      return val;
    }
  }
  return val;
}

/**
 * Format tanggal lokal YYYY-MM-DD.
 */
function formatLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

module.exports = {
  normalizeNumericInput,
  normalizeNullableNumericInput,
  zDecimal,
  zOptionalDecimal,
  zNullableDecimal,
  zPositiveInt,
  parseIdParam,
  toNum,
  toDecStr,
  preprocessJsonArray,
  formatLocalDate,
};
