const mongoose = require('mongoose');

const appReviewSchema = new mongoose.Schema({
  customerUid: { type: String, required: true, unique: true, index: true },
  customerName: { type: String, required: true, trim: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', trim: true, maxlength: 600 },
}, { timestamps: true });

module.exports = mongoose.model('AppReview', appReviewSchema);
