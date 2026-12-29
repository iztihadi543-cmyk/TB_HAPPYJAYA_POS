const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadDeliveryProof, singleFlexible } = require('../middlewares/upload.middleware');
const {
  listDeliveries,
  getDeliveryById,
  createDelivery,
  updateDeliveryStatus,
} = require('../controllers/delivery.controller');

const router = express.Router();

router.use(authenticate);

const uploadProofMiddleware = singleFlexible(uploadDeliveryProof, [
  'surat_jalan',
  'bukti',
  'foto_bukti',
  'foto',
]);

router.get('/', listDeliveries);
router.post('/', createDelivery);
router.get('/:id', getDeliveryById);
router.put('/:id', uploadProofMiddleware, updateDeliveryStatus);
router.patch('/:id/status', uploadProofMiddleware, updateDeliveryStatus);
router.put('/:id/status', uploadProofMiddleware, updateDeliveryStatus);

module.exports = router;
