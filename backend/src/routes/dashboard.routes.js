const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { getDashboardSummary } = require('../controllers/dashboard.controller');

const router = express.Router();

router.use(authenticate);

router.get('/', getDashboardSummary);

module.exports = router;
