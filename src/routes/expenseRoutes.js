const express = require('express');
const protect = require('../middleware/auth');
const {
  createExpense, getExpenses, deleteExpense, getNextNumber,
} = require('../controllers/expenseController');

const router = express.Router();

router.use(protect);

router.get('/next-number', getNextNumber);
router.post('/', createExpense);
router.get('/', getExpenses);
router.delete('/:id', deleteExpense);

module.exports = router;