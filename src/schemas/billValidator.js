const { z } = require('zod');

const money = z.coerce.number({ message: 'Enter a valid amount' }).min(0, 'Amount cannot be negative');

exports.billSchema = z.object({
  type: z.enum(['sale', 'purchase'], { message: 'Type must be sale or purchase' }),
  number: z.coerce.number().int().positive().optional(),
  party: z.string().optional().nullable(),
  date: z.coerce.date().optional(),
  items: z
    .array(
      z.object({
        item: z.string().min(1, 'Item is required'),
        quantity: z.coerce.number({ message: 'Enter a valid quantity' }).positive('Quantity must be greater than 0'),
        price: money, // rupees
      })
    )
    .min(1, 'Add at least one item'),
  paid: money.optional(), // rupees; if missing, the bill is treated as fully paid
  paymentMode: z.enum(['cash', 'online', 'unpaid']).default('cash'),
  note: z.string().trim().optional().default(''),
});

exports.expenseSchema = z.object({
  number: z.coerce.number().int().positive().optional(),
  category: z.string().trim().min(1, 'Select a category'),
  amount: z.coerce.number({ message: 'Enter a valid amount' }).positive('Amount must be greater than 0'),
  date: z.coerce.date().optional(),
  note: z.string().trim().optional().default(''),
});