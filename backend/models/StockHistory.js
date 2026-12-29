const mongoose = require('mongoose');

const stockHistorySchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  productId: { type: String, default: '' },
  productName: { type: String, required: true },
  changeQty: { type: Number, required: true },
  previousQty: { type: Number, required: true },
  newQty: { type: Number, required: true },
  reason: {
    type: String,
    enum: ['sale_confirmed', 'purchase_received', 'wastage', 'manual_adjustment', 'voice_command', 'order_cancelled_restore'],
    required: true
  },
  referenceId: { type: String, default: '' },
  actorUid: { type: String, default: '' },
  note: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('StockHistory', stockHistorySchema);
