const mongoose = require('mongoose');

const lineSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0 },
    price: { type: Number, required: true, min: 0 },     // paise, per unit
    costPrice: { type: Number, default: 0 },             // paise, per unit (for profit)
    total: { type: Number, required: true },             // paise
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['sale', 'purchase'], required: true },
    number: { type: Number, required: true },
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party' },
    date: { type: Date, default: Date.now },
    items: { type: [lineSchema], validate: (v) => v.length > 0 },
    total: { type: Number, required: true }, // paise
    paid: { type: Number, default: 0 },      // paise
    paymentMode: { type: String, enum: ['cash', 'online', 'unpaid'], default: 'cash' },
    note: { type: String, trim: true, default: '' },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

billSchema.index({ owner: 1, type: 1, number: 1 }, { unique: true });
billSchema.index({ owner: 1, type: 1, date: -1 });

module.exports = mongoose.model('Bill', billSchema);