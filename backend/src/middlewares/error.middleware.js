const { ZodError } = require('zod');
const multer = require('multer');
const { Prisma } = require('@prisma/client');
const { AppError } = require('../lib/errors');
const { removeUploadedFile, toUploadUrl } = require('./upload.middleware');

function cleanupUploadedRequestFile(req) {
  if (!req || !req.file) return;
  try {
    const fs = require('fs');
    if (req.file.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
  } catch {
    // Abaikan error pembersihan file sementara
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Endpoint tidak ditemukan: ${req.method} ${req.originalUrl}`,
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // Jika request gagal validasi setelah Multer terlanjur menyimpan file, bersihkan file orphan
  cleanupUploadedRequestFile(req);

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { errors: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    const errors = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'input',
      message: issue.message,
    }));
    return res.status(400).json({
      success: false,
      message: errors[0]?.message || 'Input data tidak valid.',
      errors,
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        message: 'Ukuran file gambar terlalu besar (maksimal 5 MB).',
      });
    }
    return res.status(400).json({
      success: false,
      message: `Gagal mengunggah file: ${err.message}`,
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : err.meta?.target;
      return res.status(409).json({
        success: false,
        message: target
          ? `Data sudah terdaftar (duplikat pada ${target}).`
          : 'Data dengan nilai tersebut sudah ada.',
      });
    }
    if (err.code === 'P2003') {
      return res.status(400).json({
        success: false,
        message: 'Data tidak dapat dihapus atau diubah karena masih terhubung dengan data lain.',
      });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({
        success: false,
        message: 'Data yang diminta tidak ditemukan.',
      });
    }
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({
      success: false,
      message: 'Format data permintaan ke database tidak valid.',
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Format JSON pada body request tidak valid.',
    });
  }

  console.error('[ERROR]', err);
  return res.status(500).json({
    success: false,
    message: 'Terjadi kesalahan internal pada server lokal.',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
  removeUploadedFile,
  toUploadUrl,
};
