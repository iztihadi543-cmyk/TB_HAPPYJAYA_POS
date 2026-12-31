const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { AppError } = require('../lib/errors');

const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : path.resolve(__dirname, '..', '..', 'uploads');
const UPLOAD_SUBFOLDERS = ['products', 'payments', 'po', 'deliveries'];

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIMETYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function ensureUploadDirectories() {
  for (const sub of UPLOAD_SUBFOLDERS) {
    const dir = path.join(UPLOADS_ROOT, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

ensureUploadDirectories();

function createImageUploader(subfolder) {
  const destinationDir = path.join(UPLOADS_ROOT, subfolder);
  if (!fs.existsSync(destinationDir)) {
    fs.mkdirSync(destinationDir, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, destinationDir);
    },
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const ext = ALLOWED_EXTENSIONS.has(rawExt) ? rawExt : '.jpg';
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
      cb(null, `${subfolder}-${uniqueSuffix}${ext}`);
    },
  });

  const fileFilter = (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isExtOk = ALLOWED_EXTENSIONS.has(ext);
    const isMimeOk = ALLOWED_MIMETYPES.has(file.mimetype);

    if (!isExtOk || !isMimeOk) {
      return cb(
        new AppError(
          400,
          'Format gambar tidak didukung. Unggah file gambar berformat JPG, JPEG, PNG, atau WEBP.'
        )
      );
    }
    cb(null, true);
  };

  return multer({
    storage,
    fileFilter,
    limits: {
      fileSize: MAX_FILE_SIZE_BYTES,
    },
  });
}

function toUploadUrl(subfolder, filename) {
  if (!filename) return null;
  return `/uploads/${subfolder}/${filename}`;
}

function removeUploadedFile(relativeUrl) {
  if (!relativeUrl || typeof relativeUrl !== 'string') return;
  if (!relativeUrl.startsWith('/uploads/')) return;
  const relativeFromUploads = relativeUrl.replace(/^\/uploads\//, '');
  const resolvedPath = path.resolve(UPLOADS_ROOT, relativeFromUploads);
  if (!resolvedPath.startsWith(UPLOADS_ROOT)) return;

  try {
    if (fs.existsSync(resolvedPath)) {
      fs.unlinkSync(resolvedPath);
    }
  } catch {
    // Abaikan kegagalan hapus file lama agar tidak membatalkan respons utama
  }
}

function singleFlexible(uploader, fieldNames = ['foto', 'bukti']) {
  const fieldsConfig = fieldNames.map((name) => ({ name, maxCount: 1 }));
  const middleware = uploader.fields(fieldsConfig);
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) return next(err);
      if (req.files && typeof req.files === 'object') {
        for (const name of fieldNames) {
          if (Array.isArray(req.files[name]) && req.files[name].length > 0) {
            req.file = req.files[name][0];
            break;
          }
        }
      }
      next();
    });
  };
}

module.exports = {
  UPLOADS_ROOT,
  ensureUploadDirectories,
  uploadProductPhoto: createImageUploader('products'),
  uploadPaymentProof: createImageUploader('payments'),
  uploadPoNote: createImageUploader('po'),
  uploadDeliveryProof: createImageUploader('deliveries'),
  singleFlexible,
  toUploadUrl,
  removeUploadedFile,
};
