const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const {
  getSalesSummaryReport,
  getStockSummaryReport,
  exportStockSummaryCsv,
  exportStockMovementsCsv,
  exportTransactionsCsv,
  exportShiftsCsv,
  listReportTransactions,
  listReportShifts,
  listAuditLogs,
} = require('../controllers/report.controller');

const router = express.Router();

router.use(authenticate);

// Tab 1: Uang Masuk / Ringkasan
router.get('/', getSalesSummaryReport);
router.get('/summary', getSalesSummaryReport);

// Tab 2: Barang Masuk & Keluar + Ekspor Rekap & Detail Mutasi CSV
router.get('/stock-summary/export', exportStockSummaryCsv);
router.get('/stock-summary', getStockSummaryReport);
router.get('/stock-movements/export', exportStockMovementsCsv);

// Tab 3: Daftar Nota + Ekspor CSV
router.get('/transactions/export', exportTransactionsCsv);
router.get('/transactions', listReportTransactions);

// Tab 4: Catatan Tutup Kasir + Ekspor CSV
router.get('/shifts/export', exportShiftsCsv);
router.get('/shifts', listReportShifts);

// Audit Logs
router.get('/audit-logs', listAuditLogs);

module.exports = router;
