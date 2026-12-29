const mongoose = require('mongoose');

const wastageSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productId: { type: String, default: '' },
  productName: { type: String, required: true },
  qty: { type: Number, required: true, min: 0.05 },
  unit: { type: String, default: 'kg' },
  estimatedLoss: { type: Number, default: 0, min: 0 },
  reason: { type: String, default: 'Spoiled / Damaged' },
  recordedByUid: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Wastage', wastageSchema);
