const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  productId: { type: String, default: '' },
  name: { type: String, required: true },
  qty: { type: Number, required: true, min: 0.05 },
  unit: { type: String, default: 'kg' },
  unitPrice: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  invoiceNumber: { type: String, required: true, index: true },
  source: { type: String, enum: ['online', 'pos_counter'], default: 'online' },
  customerUid: { type: String, default: 'walkin', index: true },
  customerName: { type: String, required: true },
  customerEmail: { type: String, default: '' },
  customerPhone: { type: String, default: '' },
  deliveryType: { type: String, enum: ['delivery', 'pickup', 'counter'], default: 'delivery' },
  deliveryAddress: { type: String, default: '' },
  deliveryCoords: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null }
  },
  deliveryDistanceKm: { type: Number, default: 0 },
  deliverySlot: { type: String, default: 'Express (45 mins)' },
  notes: { type: String, default: '' },
  items: [orderItemSchema],
  subtotal: { type: Number, default: 0, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  deliveryCharges: { type: Number, default: 0, min: 0 },
  finalAmount: { type: Number, default: 0, min: 0 },
  paymentMethod: {
    type: String,
    enum: ['Cash on Delivery', 'Cash at Store', 'UPI on Delivery', 'Razorpay'],
    default: 'Cash on Delivery'
  },
  paymentStatus: {
    type: String,
    enum: ['Pending', 'Paid', 'Refunded'],
    default: 'Pending'
  },
  status: {
    type: String,
    enum: ['Pending', 'Confirmed', 'Packing', 'Out for Delivery', 'Delivered', 'Cancelled'],
    default: 'Pending',
    index: true
  },
  stockDeducted: { type: Boolean, default: false }
}, { timestamps: true });

module.exports = mongoose.model('Order', orderSchema);
