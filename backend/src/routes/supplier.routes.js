const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const {
  listSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} = require('../controllers/purchase.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', listSuppliers);
router.post('/', createSupplier);
router.get('/:id', getSupplierById);
router.put('/:id', updateSupplier);
router.delete('/:id', deleteSupplier);

module.exports = router;
