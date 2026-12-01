const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Item = require('../models/item');
const Party = require('../models/Party');
const StockLog = require('../models/StockLog');
const Transaction = require('../models/Transaction');
const Expense = require('../models/Expense');
const { billSchema } = require('../schemas/billValidator');

const toPaise = (rupees) => Math.round(rupees * 100);

const nextNumber = async (owner, type) => {
  const last = await Bill.findOne({ owner, type }).sort({ number: -1 }).select('number');
  return last ? last.number + 1 : 1;
};

const withStatus = (bill) => {
  const b = bill.toObject ? bill.toObject() : bill;
  b.status = b.paid >= b.total ? 'paid' : b.paid > 0 ? 'partial' : 'unpaid';
  return b;
};

// NEXT NUMBER (for the form)
exports.getNextNumber = async (req, res) => {
  try {
    const { type } = req.query;
    if (!['sale', 'purchase'].includes(type)) {
      return res.status(400).json({ message: 'type must be sale or purchase' });
    }
    res.json({ number: await nextNumber(req.user._id, type) });
  } catch (error) {
    console.error('Next number error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// CREATE BILL (sale or purchase)
exports.createBill = async (req, res) => {
  try {
    const result = billSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: result.error.issues[0].message });
    }
    const data = result.data;
    const owner = req.user._id;
    const isSale = data.type === 'sale';

    // Items
    const ids = [...new Set(data.items.map((l) => l.item))];
    if (!ids.every((id) => mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: 'Invalid item' });
    }
    const dbItems = await Item.find({ _id: { $in: ids }, owner, isDeleted: false });
    const itemMap = new Map(dbItems.map((i) => [String(i._id), i]));
    if (itemMap.size !== ids.length) {
      return res.status(404).json({ message: 'An item was not found' });
    }

    // Stock check for sales (sum quantities if the same item is on two lines)
    if (isSale) {
      const need = new Map();
      data.items.forEach((l) => need.set(l.item, (need.get(l.item) || 0) + l.quantity));
      for (const [id, qty] of need) {
        const it = itemMap.get(id);
        if (it.currentStock < qty) {
          return res.status(400).json({ message: `Not enough stock for ${it.name}` });
        }
      }
    }

    // Lines and totals
    const lines = data.items.map((l) => {
      const it = itemMap.get(l.item);
      const price = toPaise(l.price);
      return {
        item: it._id,
        name: it.name,
        quantity: l.quantity,
        price,
        costPrice: it.purchasePrice,
        total: Math.round(price * l.quantity),
      };
    });
    const total = lines.reduce((s, l) => s + l.total, 0);
    const paid = data.paid === undefined ? total : toPaise(data.paid);

    if (paid > total) {
      return res.status(400).json({ message: 'Paid amount cannot be more than the bill total' });
    }

    // Party
    let party = null;
    if (data.party) {
      if (!mongoose.isValidObjectId(data.party)) {
        return res.status(400).json({ message: 'Invalid party' });
      }
      party = await Party.findOne({ _id: data.party, owner, isDeleted: false });
      if (!party) return res.status(404).json({ message: 'Party not found' });
    }
    if (!isSale && !party) {
      return res.status(400).json({ message: 'Select a party for the purchase' });
    }
    if (paid < total && !party) {
      return res.status(400).json({ message: 'Select a party for a bill that is not fully paid' });
    }

    // Number
    let number = data.number;
    if (number) {
      const taken = await Bill.exists({ owner, type: data.type, number });
      if (taken) return res.status(400).json({ message: 'This bill number is already used' });
    } else {
      number = await nextNumber(owner, data.type);
    }

    const bill = await Bill.create({
      owner,
      type: data.type,
      number,
      party: party ? party._id : undefined,
      date: data.date,
      items: lines,
      total,
      paid,
      paymentMode: data.paymentMode,
      note: data.note,
    });

    // Stock and stock log
    for (const l of lines) {
      const change = isSale ? -l.quantity : l.quantity;
      await Item.updateOne({ _id: l.item }, { $inc: { currentStock: change } });
      await StockLog.create({
        owner,
        item: l.item,
        change,
        reason: isSale ? 'sale' : 'purchase',
        createdAt: bill.date,
      });
    }

    // Party balance and ledger entry for the unpaid part
    const due = total - paid;
    if (party && due > 0) {
      await Party.updateOne({ _id: party._id }, { $inc: { balance: isSale ? due : -due } });
      await Transaction.create({
        owner,
        party: party._id,
        type: isSale ? 'gave' : 'got',
        amount: due,
        note: `${isSale ? 'Sale Bill' : 'Purchase'} #${number}`,
        date: bill.date,
      });
    }

    res.status(201).json({ message: 'Bill saved', bill: withStatus(bill) });
  } catch (error) {
    console.error('Create bill error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// LIST (?type=sale|purchase&search=kahan)
exports.getBills = async (req, res) => {
  try {
    const { type, search } = req.query;
    if (!['sale', 'purchase'].includes(type)) {
      return res.status(400).json({ message: 'type must be sale or purchase' });
    }

    let bills = await Bill.find({ owner: req.user._id, type, isDeleted: false })
      .populate('party', 'name')
      .sort({ date: -1, number: -1 })
      .limit(300);

    const q = (search || '').trim().toLowerCase();
    if (q) {
      bills = bills.filter(
        (b) =>
          String(b.number).includes(q) ||
          (b.party && b.party.name.toLowerCase().includes(q)) ||
          (!b.party && 'cash sale'.includes(q))
      );
    }

    res.json({ bills: bills.map(withStatus) });
  } catch (error) {
    console.error('Get bills error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// GET ONE
exports.getBill = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Bill not found' });
    }
    const bill = await Bill.findOne({
      _id: req.params.id, owner: req.user._id, isDeleted: false,
    })
      .populate('party', 'name phone address gstin balance')
      .populate('owner', 'name phone businessName businessAddress');

    if (!bill) return res.status(404).json({ message: 'Bill not found' });
    res.json({ bill: withStatus(bill) });
  } catch (error) {
    console.error('Get bill error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// GET REMINDER DETAILS FOR A BILL
exports.getReminder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: 'Bill not found' });
    }
    const bill = await Bill.findOne({
      _id: req.params.id, owner: req.user._id, isDeleted: false,
    }).populate('party', 'name phone balance');

    if (!bill) return res.status(404).json({ message: 'Bill not found' });

    const owner = req.user;
    const storeName = owner.businessName || 'My Business';
    const partyName = bill.party ? bill.party.name : 'Customer';
    const due = Math.max(0, bill.total - bill.paid);
    const balance = bill.party ? bill.party.balance : due;
    const dueInRupees = Math.round(due / 100);
    const balanceInRupees = Math.round(balance / 100);
    const dateFormatted = new Date(bill.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

    const defaultTemplate = `Hi, Entry added for Rs -{amount} on {date}.\nTotal dues : Rs +{balance}.\nThank you\n{businessName}`;
    const template = (owner.smsTemplate && owner.smsTemplate.trim()) ? owner.smsTemplate : defaultTemplate;
    let message = template
      .replace(/\{amount\}/g, String(dueInRupees))
      .replace(/\{balance\}/g, String(balanceInRupees))
      .replace(/\{date\}/g, dateFormatted)
      .replace(/\{businessName\}/g, storeName)
      .replace(/\{partyName\}/g, partyName);

    let qrUrl = '';
    if (owner.paymentQrCode) {
      qrUrl = owner.paymentQrCode.startsWith('http')
        ? owner.paymentQrCode
        : `${req.protocol}://${req.get('host')}${owner.paymentQrCode}`;
    }

    res.json({
      phone: bill.party ? bill.party.phone : '',
      partyName,
      due: due / 100,
      balance: balance / 100,
      message,
      storeName,
      qrUrl,
    });
  } catch (error) {
    console.error('Get reminder error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// SUMMARY (header cards). The app sends its own local day and month boundaries.
exports.getSummary = async (req, res) => {
  try {
    const owner = req.user._id;
    const d = (v) => new Date(v);
    const { todayStart, todayEnd, monthStart, monthEnd } = req.query;
    if ([todayStart, todayEnd, monthStart, monthEnd].some((v) => !v || isNaN(d(v)))) {
      return res.status(400).json({ message: 'Valid date range is required' });
    }

    const billSum = async (type, from, to) => {
      const r = await Bill.aggregate([
        { $match: { owner, type, isDeleted: false, date: { $gte: d(from), $lt: d(to) } } },
        { $group: { _id: null, total: { $sum: '$total' }, paid: { $sum: '$paid' } } },
      ]);
      return r[0] || { total: 0, paid: 0 };
    };
    const expenseSum = async (from, to) => {
      const r = await Expense.aggregate([
        { $match: { owner, isDeleted: false, date: { $gte: d(from), $lt: d(to) } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      return r[0] ? r[0].total : 0;
    };

    const [monthSale, monthPurchase, todaySale, todayPurchase, todayExpense] = await Promise.all([
      billSum('sale', monthStart, monthEnd),
      billSum('purchase', monthStart, monthEnd),
      billSum('sale', todayStart, todayEnd),
      billSum('purchase', todayStart, todayEnd),
      expenseSum(todayStart, todayEnd),
    ]);

    res.json({
      monthlySales: monthSale.total,
      monthlyPurchases: monthPurchase.total,
      todayIn: todaySale.paid,
      todayOut: todayPurchase.paid + todayExpense,
    });
  } catch (error) {
    console.error('Summary error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};