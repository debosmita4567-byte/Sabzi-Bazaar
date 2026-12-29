const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipientUid: { type: String, default: '', index: true },
  targetRole: { type: String, enum: ['customer', 'shopkeeper'], required: true, index: true },
  type: { type: String, default: 'info' },
  title: { type: String, required: true },
  message: { type: String, required: true },
  read: { type: Boolean, default: false, index: true },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
