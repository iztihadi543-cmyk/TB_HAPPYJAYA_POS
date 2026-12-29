const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const {
  listStockAlerts,
  listStockMovements,
  createStockOpname,
  listStockOpnames,
  createProductReturn,
  listProductReturns,
} = require('../controllers/inventory.controller');

const router = express.Router();

router.use(authenticate);

router.get('/alerts', listStockAlerts);
router.get('/movements', listStockMovements);
router.get('/opnames', listStockOpnames);
router.post('/opname', createStockOpname);
router.get('/returns', listProductReturns);
router.post('/returns', createProductReturn);

module.exports = router;
