const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'happy_jaya_pos_local_secret_2026';
}

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(401, 'Sesi login tidak ditemukan. Silakan masuk terlebih dahulu.');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError(401, 'Token autentikasi kosong. Silakan masuk kembali.');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError(401, 'Sesi login telah berakhir. Silakan masuk kembali.');
    }
    throw new AppError(401, 'Token autentikasi tidak valid.');
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      nama: true,
      username: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, 'Akun pengguna tidak ditemukan atau sudah dinonaktifkan.');
  }

  req.user = user;
  next();
}

module.exports = {
  authenticate,
  getJwtSecret,
};
