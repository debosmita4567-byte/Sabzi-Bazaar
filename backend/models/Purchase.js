const mongoose = require('mongoose');

const purchaseItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productId: { type: String, default: '' },
  name: { type: String, required: true },
  qty: { type: Number, required: true, min: 0.1 },
  unit: { type: String, default: 'kg' },
  costPerUnit: { type: Number, required: true, min: 0 },
  totalCost: { type: Number, required: true, min: 0 }
}, { _id: false });

const purchaseSchema = new mongoose.Schema({
  purchaseBillNumber: { type: String, required: true, unique: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  supplierName: { type: String, required: true },
  supplierPhone: { type: String, default: '' },
  items: [purchaseItemSchema],
  totalAmount: { type: Number, required: true, min: 0 },
  paymentStatus: { type: String, enum: ['Paid', 'Pending'], default: 'Paid' },
  notes: { type: String, default: '' },
  recordedByUid: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Purchase', purchaseSchema);
