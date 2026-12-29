const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadPaymentProof } = require('../middlewares/upload.middleware');
const {
  getActiveShift,
  listShifts,
  getShiftById,
  openShift,
  addCashExpense,
  closeShift,
} = require('../controllers/shift.controller');

const router = express.Router();

router.use(authenticate);

router.get('/active', getActiveShift);
router.get('/current', getActiveShift);
router.get('/', listShifts);
router.post('/open', openShift);
router.post('/expenses', uploadPaymentProof.single('bukti'), addCashExpense);
router.post('/close', closeShift);

router.get('/:id', getShiftById);
router.post('/:id/expenses', uploadPaymentProof.single('bukti'), addCashExpense);
router.post('/:id/close', closeShift);

module.exports = router;
