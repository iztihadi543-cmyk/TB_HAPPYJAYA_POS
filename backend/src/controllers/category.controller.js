const { z } = require('zod');
const prisma = require('../lib/prisma');
const { AppError } = require('../lib/errors');
const { parseIdParam } = require('../lib/validators');

const categorySchema = z.object({
  nama: z
    .string({ message: 'Nama kategori wajib diisi.' })
    .trim()
    .min(1, 'Nama kategori wajib diisi.')
    .max(191, 'Nama kategori maksimal 191 karakter.'),
});

async function listCategories(_req, res) {
  const [categories, groupedCounts] = await Promise.all([
    prisma.category.findMany({
      orderBy: { id: 'asc' },
    }),
    prisma.product.groupBy({
      by: ['categoryId', 'isActive'],
      _count: { _all: true },
    }),
  ]);

  const countMap = new Map();
  for (const row of groupedCounts) {
    const current = countMap.get(row.categoryId) || { active: 0, total: 0 };
    current.total += row._count._all;
    if (row.isActive) {
      current.active += row._count._all;
    }
    countMap.set(row.categoryId, current);
  }

  const formatted = categories.map((cat) => {
    const counts = countMap.get(cat.id) || { active: 0, total: 0 };
    return {
      id: cat.id,
      nama: cat.nama,
      jumlah_barang: counts.active,
      total_produk_terkait: counts.total,
      digunakan: counts.active > 0,
      dapat_dihapus: counts.active === 0,
    };
  });

  res.json({
    success: true,
    data: formatted,
  });
}

async function getCategoryById(req, res) {
  const id = parseIdParam(req.params.id, 'ID Kategori');
  const category = await prisma.category.findUnique({
    where: { id },
  });

  if (!category) {
    throw new AppError(404, 'Kategori barang tidak ditemukan.');
  }

  const [activeCount, totalCount] = await Promise.all([
    prisma.product.count({ where: { categoryId: id, isActive: true } }),
    prisma.product.count({ where: { categoryId: id } }),
  ]);

  res.json({
    success: true,
    data: {
      id: category.id,
      nama: category.nama,
      jumlah_barang: activeCount,
      total_produk_terkait: totalCount,
      digunakan: activeCount > 0,
      dapat_dihapus: activeCount === 0,
    },
  });
}

async function createCategory(req, res) {
  const { nama } = categorySchema.parse(req.body || {});

  const duplicate = await prisma.category.findFirst({
    where: { nama },
  });
  if (duplicate) {
    throw new AppError(409, `Kategori "${nama}" sudah terdaftar.`);
  }

  const created = await prisma.$transaction(async (tx) => {
    const cat = await tx.category.create({
      data: { nama },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'TAMBAH_KATEGORI',
        detail: `Menambahkan kategori barang baru: "${cat.nama}" (#${cat.id})`,
      },
    });

    return cat;
  });

  res.status(201).json({
    success: true,
    message: 'Kategori barang berhasil ditambahkan.',
    data: {
      id: created.id,
      nama: created.nama,
      jumlah_barang: 0,
      total_produk_terkait: 0,
      digunakan: false,
      dapat_dihapus: true,
    },
  });
}

async function updateCategory(req, res) {
  const id = parseIdParam(req.params.id, 'ID Kategori');
  const { nama } = categorySchema.parse(req.body || {});

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'Kategori barang tidak ditemukan.');
  }

  const duplicate = await prisma.category.findFirst({
    where: {
      nama,
      id: { not: id },
    },
  });
  if (duplicate) {
    throw new AppError(409, `Kategori "${nama}" sudah terdaftar.`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const cat = await tx.category.update({
      where: { id },
      data: { nama },
    });

    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'UBAH_KATEGORI',
        detail: `Mengubah nama kategori #${id} dari "${existing.nama}" menjadi "${cat.nama}"`,
      },
    });

    return cat;
  });

  const [activeCount, totalCount] = await Promise.all([
    prisma.product.count({ where: { categoryId: id, isActive: true } }),
    prisma.product.count({ where: { categoryId: id } }),
  ]);

  res.json({
    success: true,
    message: 'Kategori barang berhasil diperbarui.',
    data: {
      id: updated.id,
      nama: updated.nama,
      jumlah_barang: activeCount,
      total_produk_terkait: totalCount,
      digunakan: activeCount > 0,
      dapat_dihapus: activeCount === 0,
    },
  });
}

async function deleteCategory(req, res) {
  const id = parseIdParam(req.params.id, 'ID Kategori');

  const existing = await prisma.category.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, 'Kategori barang tidak ditemukan.');
  }

  const [activeCount, totalCount] = await Promise.all([
    prisma.product.count({ where: { categoryId: id, isActive: true } }),
    prisma.product.count({ where: { categoryId: id } }),
  ]);

  if (activeCount > 0) {
    throw new AppError(
      400,
      `Kategori "${existing.nama}" tidak dapat dihapus karena masih digunakan oleh ${activeCount} barang aktif.`
    );
  }

  await prisma.$transaction(async (tx) => {
    const inactiveProducts = await tx.product.findMany({
      where: { categoryId: id, isActive: false },
      select: {
        id: true,
        _count: {
          select: {
            transactionItems: true,
            purchaseOrderItems: true,
            stockMovements: true,
            returns: true,
            stockOpnames: true,
          },
        },
      },
    });

    if (inactiveProducts.length > 0) {
      let fallbackCategory = null;
      for (const prod of inactiveProducts) {
        const refCount =
          prod._count.transactionItems +
          prod._count.purchaseOrderItems +
          prod._count.stockMovements +
          prod._count.returns +
          prod._count.stockOpnames;

        if (refCount === 0) {
          await tx.priceHistory.deleteMany({ where: { productId: prod.id } });
          await tx.product.delete({ where: { id: prod.id } });
        } else {
          if (!fallbackCategory) {
            fallbackCategory = await tx.category.findFirst({
              where: { id: { not: id } },
              orderBy: { id: 'asc' },
            });
          }
          if (!fallbackCategory) {
            throw new AppError(
              400,
              `Kategori "${existing.nama}" tidak dapat dihapus karena merupakan satu-satunya kategori yang memiliki riwayat barang.`
            );
          }
          await tx.product.update({
            where: { id: prod.id },
            data: { categoryId: fallbackCategory.id },
          });
        }
      }
    }

    await tx.category.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        userId: req.user.id,
        aksi: 'HAPUS_KATEGORI',
        detail: `Menghapus kategori barang "${existing.nama}" (#${id})`,
      },
    });
  });

  res.json({
    success: true,
    message: `Kategori "${existing.nama}" berhasil dihapus.`,
  });
}

module.exports = {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
