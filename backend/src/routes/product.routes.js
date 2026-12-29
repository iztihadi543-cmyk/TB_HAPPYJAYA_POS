const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { uploadProductPhoto } = require('../middlewares/upload.middleware');
const {
  listProducts,
  getProductById,
  createProduct,
  quickAddProduct,
  updateProduct,
  replaceProductUnits,
  getProductPriceHistories,
  deleteProduct,
  exportProductsCsv,
} = require('../controllers/product.controller');

const router = express.Router();

router.use(authenticate);

// Route statis WAJIB di atas route dinamis /:id
router.get('/export', exportProductsCsv);
router.post('/quick', uploadProductPhoto.single('foto'), quickAddProduct);

router.get('/', listProducts);
router.post('/', uploadProductPhoto.single('foto'), createProduct);

router.get('/:id', getProductById);
router.put('/:id', uploadProductPhoto.single('foto'), updateProduct);
router.put('/:id/units', replaceProductUnits);
router.get('/:id/price-histories', getProductPriceHistories);
router.delete('/:id', deleteProduct);

module.exports = router;
