const express = require('express');
const { authenticate } = require('../middlewares/auth.middleware');
const { login, getMe } = require('../controllers/auth.controller');

const router = express.Router();

router.post('/login', login);
router.get('/me', authenticate, getMe);

module.exports = router;
