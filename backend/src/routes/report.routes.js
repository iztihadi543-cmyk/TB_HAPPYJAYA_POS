const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const {
  getSalesSummaryReport,
  getStockSummaryReport,
  exportStockSummaryCsv,
  listReportTransactions,
  listReportShifts,
  listAuditLogs,
} = require('../controllers/report.controller');

const router = express.Router();

router.use(authenticate);

// Tab 1: Ringkasan
router.get('/', getSalesSummaryReport);
router.get('/summary', getSalesSummaryReport);

// Tab 2: Rekap Barang Bulanan & Ekspor CSV
router.get('/stock-summary/export', exportStockSummaryCsv);
router.get('/stock-summary', getStockSummaryReport);

// Tab 3: Riwayat Transaksi
router.get('/transactions', listReportTransactions);

// Tab 4: Riwayat Shift
router.get('/shifts', listReportShifts);

// Audit Logs
router.get('/audit-logs', listAuditLogs);

module.exports = router;
