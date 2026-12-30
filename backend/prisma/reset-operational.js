const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    // 1. Bersihkan seluruh data uji coba operasional sesuai urutan foreign key yang aman
    const debtPayments = await tx.debtPayment.deleteMany();
    const deliveries = await tx.delivery.deleteMany();
    const returns = await tx.productReturn.deleteMany();
    const transactionItems = await tx.transactionItem.deleteMany();
    const transactions = await tx.transaction.deleteMany();
    const purchaseOrderItems = await tx.purchaseOrderItem.deleteMany();
    const purchaseOrders = await tx.purchaseOrder.deleteMany();
    const stockMovements = await tx.stockMovement.deleteMany();
    const stockOpnames = await tx.stockOpname.deleteMany();
    const cashExpenses = await tx.cashExpense.deleteMany();
    const cashierShifts = await tx.cashierShift.deleteMany();
    const auditLogs = await tx.auditLog.deleteMany();

    // 2. Hapus kategori "Bahan Pokok" beserta produk dummy non-bangunan yang menempel padanya
    const allCategories = await tx.category.findMany({
      include: { products: { select: { id: true, nama: true, isActive: true } } },
    });
    const bahanPokokCategories = allCategories.filter((c) =>
      c.nama.toLowerCase().includes('bahan pokok')
    );

    const removedCategories = [];
    const removedDummyProducts = [];

    for (const cat of bahanPokokCategories) {
      for (const prod of cat.products) {
        await tx.priceHistory.deleteMany({ where: { productId: prod.id } });
        await tx.product.delete({ where: { id: prod.id } });
        removedDummyProducts.push({
          id: prod.id,
          nama: prod.nama,
          isActive: prod.isActive,
          categoryNama: cat.nama,
        });
      }
      await tx.category.delete({ where: { id: cat.id } });
      removedCategories.push({ id: cat.id, nama: cat.nama });
    }

    // 3. Reset seluruh stok_saat_ini produk tersisa menjadi 0
    const resetProducts = await tx.product.updateMany({
      data: { stokSaatIni: '0.000' },
    });

    // 4. Verifikasi jumlah data setelah pembersihan
    const [
      usersCount,
      categoriesRemaining,
      productsRemaining,
      txCount,
      mvCount,
      shiftCount,
      auditCount,
    ] = await Promise.all([
      tx.user.count(),
      tx.category.findMany({ orderBy: { id: 'asc' }, select: { id: true, nama: true } }),
      tx.product.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, nama: true, isActive: true, stokSaatIni: true },
      }),
      tx.transaction.count(),
      tx.stockMovement.count(),
      tx.cashierShift.count(),
      tx.auditLog.count(),
    ]);

    return {
      deleted: {
        debtPayments: debtPayments.count,
        deliveries: deliveries.count,
        returns: returns.count,
        transactionItems: transactionItems.count,
        transactions: transactions.count,
        purchaseOrderItems: purchaseOrderItems.count,
        purchaseOrders: purchaseOrders.count,
        stockMovements: stockMovements.count,
        stockOpnames: stockOpnames.count,
        cashExpenses: cashExpenses.count,
        cashierShifts: cashierShifts.count,
        auditLogs: auditLogs.count,
        removedDummyProducts,
        removedCategories,
      },
      resetStokProductsCount: resetProducts.count,
      remaining: {
        usersCount,
        categories: categoriesRemaining,
        products: productsRemaining.map((p) => ({
          ...p,
          stokSaatIni: Number(p.stokSaatIni),
        })),
        transactionsCount: txCount,
        stockMovementsCount: mvCount,
        cashierShiftsCount: shiftCount,
        auditLogsCount: auditCount,
      },
    };
  });

  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error('RESET_OPERATIONAL_ERROR:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
