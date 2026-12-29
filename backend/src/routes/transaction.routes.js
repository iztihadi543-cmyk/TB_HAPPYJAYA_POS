const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadPaymentProof, singleFlexible } = require('../middlewares/upload.middleware');
const {
  createTransaction,
  listTransactions,
  getTransactionDetail,
  getTransactionByNota,
  voidTransaction,
} = require('../controllers/transaction.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', listTransactions);
router.post(
  '/',
  singleFlexible(uploadPaymentProof, ['bukti_bayar', 'bukti', 'foto']),
  createTransaction
);
router.get('/nota/:noNota', getTransactionByNota);
router.get('/:id', getTransactionDetail);
router.post('/:id/void', voidTransaction);

module.exports = router;
