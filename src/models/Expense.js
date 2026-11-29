const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    number: { type: Number, required: true },
    category: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 1 }, // paise
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true, default: '' },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

expenseSchema.index({ owner: 1, number: 1 }, { unique: true });
expenseSchema.index({ owner: 1, date: -1 });

module.exports = mongoose.model('Expense', expenseSchema);