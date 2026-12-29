const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadPaymentProof, singleFlexible } = require('../middlewares/upload.middleware');
const {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  listActiveDebts,
  listDebtPayments,
  createDebtPayment,
} = require('../controllers/customer.controller');

const router = express.Router();

router.use(authenticate);

// Route statis WAJIB di atas /:id
router.get('/debts', listActiveDebts);
router.get('/debt-payments', listDebtPayments);
router.post(
  '/debt-payments',
  singleFlexible(uploadPaymentProof, ['bukti_bayar', 'bukti', 'foto']),
  createDebtPayment
);

router.get('/', listCustomers);
router.post('/', createCustomer);

router.get('/:id', getCustomerById);
router.put('/:id', updateCustomer);
router.delete('/:id', deleteCustomer);
router.get('/:id/debt-payments', listDebtPayments);
router.post(
  '/:id/debt-payments',
  singleFlexible(uploadPaymentProof, ['bukti_bayar', 'bukti', 'foto']),
  createDebtPayment
);

module.exports = router;
