const express = require('express');
const protect = require('../middleware/auth');
const { stockSummary, profitLoss } = require('../controllers/reportController');

const router = express.Router();

router.use(protect);

router.get('/stock-summary', stockSummary);
router.get('/profit-loss', profitLoss);

module.exports = router;