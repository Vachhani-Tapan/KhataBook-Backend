const mongoose = require('mongoose');
const Expense = require('../models/Expense');
const { expenseSchema } = require('../schemas/billValidator');

const toPaise = (rupees) => Math.round(rupees * 100);

const nextNumber = async (owner) => {
  const last = await Expense.findOne({ owner }).sort({ number: -1 }).select('number');
  return last ? last.number + 1 : 1;
};

exports.getNextNumber = async (req, res) => {
  try {
    res.json({ number: await nextNumber(req.user._id) });
  } catch (error) {
    console.error('Next expense number error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.createExpense = async (req, res) => {
  try {
    const result = expenseSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: result.error.issues[0].message });
    }
    const data = result.data;
    const owner = req.user._id;

    let number = data.number;
    if (number) {
      if (await Expense.exists({ owner, number })) {
        return res.status(400).json({ message: 'This expense number is already used' });
      }
    } else {
      number = await nextNumber(owner);
    }

    const expense = await Expense.create({
      owner,
      number,
      category: data.category,
      amount: toPaise(data.amount),
      date: data.date,
      note: data.note,
    });
    res.status(201).json({ message: 'Expense saved', expense });
  } catch (error) {
    console.error('Create expense error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getExpenses = async (req, res) => {
  try {
    let expenses = await Expense.find({ owner: req.user._id, isDeleted: false })
      .sort({ date: -1, number: -1 })
      .limit(300);

    const q = (req.query.search || '').trim().toLowerCase();
    if (q) {
      expenses = expenses.filter(
        (e) => e.category.toLowerCase().includes(q) || String(e.number).includes(q)
      );
    }
    res.json({ expenses });
  } catch (error) {
    console.error('Get expenses error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Expense not found' });
    }
    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, owner: req.user._id, isDeleted: false },
      { isDeleted: true },
      { new: true }
    );
    if (!expense) return res.status(404).json({ message: 'Expense not found' });
    res.json({ message: 'Expense deleted' });
  } catch (error) {
    console.error('Delete expense error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};