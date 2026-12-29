const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadPoNote, singleFlexible } = require('../middlewares/upload.middleware');
const {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  updatePurchaseOrder,
  receivePurchaseOrder,
} = require('../controllers/purchase.controller');

const router = express.Router();

router.use(authenticate);

// Sub-route Pemasok (/api/purchases/suppliers)
router.get('/suppliers', listSuppliers);
router.post('/suppliers', createSupplier);
router.get('/suppliers/:id', getSupplierById);
router.put('/suppliers/:id', updateSupplier);
router.delete('/suppliers/:id', deleteSupplier);

// Route Kulakan PO (/api/purchases)
router.get('/', listPurchaseOrders);
router.post('/', createPurchaseOrder);
router.get('/:id', getPurchaseOrderById);
router.put('/:id', updatePurchaseOrder);
router.post(
  '/:id/receive',
  singleFlexible(uploadPoNote, ['nota_kulakan', 'nota', 'foto_nota', 'foto']),
  receivePurchaseOrder
);

module.exports = router;
