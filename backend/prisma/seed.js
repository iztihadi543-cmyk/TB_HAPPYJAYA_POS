const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  // 1. Buat akun Admin bawaan (jika belum ada)
  const passwordHash = await bcrypt.hash('admin123', 10);
  const pinHash = await bcrypt.hash('123456', 10);

  await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      nama: 'Pemilik Happy Jaya',
      username: 'admin',
      passwordHash,
      role: 'ADMIN',
      pinHash,
      isActive: true,
    },
  });

  // 2. Buat kategori dasar toko bangunan
  const kategoriAwal = [
    'Bahan Pokok (Semen & Pasir)',
    'Cat & Pelapis',
    'Pipa & Aksesoris PVC',
    'Keramik & Granit',
    'Perkakas & Tukang',
    'Barang Takaran (Paku, Baut, Kabel)',
  ];

  for (const nama of kategoriAwal) {
    await prisma.category.upsert({
      where: { nama },
      update: {},
      create: { nama },
    });
  }

  console.log('Data awal (Admin & Kategori) berhasil dimasukkan!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });