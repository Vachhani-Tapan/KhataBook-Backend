const express = require('express');
const protect = require('../middleware/auth');
const {
  createBill, getBills, getBill, getNextNumber, getSummary, getReminder,
} = require('../controllers/billController');

const router = express.Router();

router.use(protect);

router.get('/summary', getSummary);
router.get('/next-number', getNextNumber);
router.post('/', createBill);
router.get('/', getBills);
router.get('/:id', getBill);
router.get('/:id/reminder', getReminder);

module.exports = router;