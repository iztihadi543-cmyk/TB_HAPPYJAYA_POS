const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const { getJwtSecret } = require('../middlewares/auth.middleware');
const { findActiveShiftWithRelations } = require('./shift.controller');

const loginSchema = z.object({
  username: z
    .string({ message: 'Nama pengguna wajib diisi.' })
    .trim()
    .min(1, 'Nama pengguna wajib diisi.'),
  password: z
    .string({ message: 'Kata sandi wajib diisi.' })
    .min(1, 'Kata sandi wajib diisi.'),
});

async function login(req, res) {
  const { username, password } = loginSchema.parse(req.body || {});

  const user = await prisma.user.findUnique({
    where: { username },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, 'Nama pengguna atau kata sandi salah.');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'Nama pengguna atau kata sandi salah.');
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  const token = jwt.sign(
    {
      userId: user.id,
      username: user.username,
      role: user.role,
    },
    getJwtSecret(),
    { expiresIn }
  );

  const activeShift = await findActiveShiftWithRelations(prisma);

  res.json({
    success: true,
    message: 'Berhasil masuk.',
    data: {
      token,
      user: {
        id: user.id,
        nama: user.nama,
        username: user.username,
        role: user.role,
        is_active: user.isActive,
      },
      active_shift: activeShift,
    },
  });
}

async function getMe(req, res) {
  const activeShift = await findActiveShiftWithRelations(prisma);

  res.json({
    success: true,
    data: {
      user: {
        id: req.user.id,
        nama: req.user.nama,
        username: req.user.username,
        role: req.user.role,
        is_active: req.user.isActive,
      },
      active_shift: activeShift,
    },
  });
}

module.exports = {
  login,
  getMe,
};
