const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: { type: String, required: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['owner', 'staff'], default: 'owner' },
    businessName: { type: String, default: 'My Business', trim: true },
    businessAddress: { type: String, default: '', trim: true },
    businessCategory: { type: String, default: '', trim: true },
    businessType: { type: String, default: '', trim: true },
    profilePhoto: { type: String, default: '' },
    smsSenderType: { type: String, enum: ['my_number', 'khatabook_sms'], default: 'my_number' },
    simCard: { type: String, default: 'Default' },
    smsTemplate: { type: String, default: '' },
    paymentQrCode: { type: String, default: '' },
    shop: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User' , userSchema);