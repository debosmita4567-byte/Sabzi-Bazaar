const mongoose = require('mongoose');

const billSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true, index: true },
  billType: { type: String, enum: ['customer_sale', 'supplier_purchase'], default: 'customer_sale', index: true },
  orderNumber: { type: String, default: '' },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', default: null },
  customerUid: { type: String, default: '' },
  shopDetails: {
    name: { type: String, default: 'Maa Durga Sabzi & Fruit Bazar' },
    address: { type: String, default: 'Stall #12, Sabzi Mandi Market Road' },
    phone: { type: String, default: '+91 98765 43210' }
  },
  partyDetails: {
    name: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    address: { type: String, default: '' }
  },
  items: [{
    name: String,
    qty: Number,
    unit: String,
    unitPrice: Number,
    total: Number
  }],
  subtotal: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  deliveryCharges: { type: Number, default: 0 },
  finalAmount: { type: Number, default: 0 },
  paymentMethod: { type: String, default: 'Cash on Delivery' },
  paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Refunded'], default: 'Pending' }
}, { timestamps: true });

module.exports = mongoose.model('Bill', billSchema);
