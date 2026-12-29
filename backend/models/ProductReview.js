const mongoose = require('mongoose');

const productReviewSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  productId: { type: String, required: true, index: true },
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  orderNumber: { type: String, default: '' },
  customerUid: { type: String, required: true, index: true },
  customerName: { type: String, required: true, trim: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', trim: true, maxlength: 600 },
}, { timestamps: true });

productReviewSchema.index(
  { customerUid: 1, orderId: 1, productId: 1 },
  { unique: true }
);

module.exports = mongoose.model('ProductReview', productReviewSchema);
