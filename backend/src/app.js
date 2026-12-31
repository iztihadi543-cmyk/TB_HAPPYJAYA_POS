const express = require('express');
const cors = require('cors');
const prisma = require('./lib/prisma');
const { UPLOADS_ROOT, ensureUploadDirectories } = require('./middlewares/upload.middleware');
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');

const authRoutes = require('./routes/auth.routes');
const shiftRoutes = require('./routes/shift.routes');
const categoryRoutes = require('./routes/category.routes');
const productRoutes = require('./routes/product.routes');
const transactionRoutes = require('./routes/transaction.routes');
const customerRoutes = require('./routes/customer.routes');
const inventoryRoutes = require('./routes/inventory.routes');
const purchaseRoutes = require('./routes/purchase.routes');
const supplierRoutes = require('./routes/supplier.routes');
const deliveryRoutes = require('./routes/delivery.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const reportRoutes = require('./routes/report.routes');

ensureUploadDirectories();

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      // Izinkan aplikasi desktop Electron terpaket (Origin tidak ada, 'null', atau file://)
      // serta akses lokal development (localhost / 127.0.0.1)
      if (
        !origin ||
        origin === 'null' ||
        origin.startsWith('file://') ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
    exposedHeaders: ['Content-Disposition'],
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ekspos folder lokal backend/uploads/ sebagai static file di /uploads/...
app.use('/uploads', express.static(UPLOADS_ROOT));

app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Server Backend Happy Jaya POS berjalan normal!',
  });
});

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'disconnected',
      message: 'Database MySQL belum terhubung.',
      timestamp: new Date().toISOString(),
    });
  }
});

// Modul REST API Fase 2A & Fase 2B
app.use('/api/auth', authRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/purchase-orders', purchaseRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/deliveries', deliveryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);

// 404 & Global Error Handler
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
