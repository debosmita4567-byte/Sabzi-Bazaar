const mongoose = require('mongoose');

const savedAddressSchema = new mongoose.Schema({
  label: { type: String, default: 'Home' },
  address: { type: String, required: true },
  lat: { type: Number, default: null },
  lng: { type: Number, default: null },
  distanceKm: { type: Number, default: null },
  isDefault: { type: Boolean, default: false }
}, { _id: true });

const userSchema = new mongoose.Schema({
  firebaseUid: { type: String, required: true, unique: true, index: true },
  email: { type: String, default: '', lowercase: true, trim: true },
  emailVerified: { type: Boolean, default: false },
  name: { type: String, default: 'User' },
  phone: { type: String, default: '' },
  role: { type: String, enum: ['customer', 'shopkeeper'], default: 'customer', index: true },
  savedAddresses: [savedAddressSchema],
  fcmTokens: [{ type: String }],
  shopName: { type: String, default: 'Maa Durga Sabzi & Fruit Bazar' },
  shopAddress: { type: String, default: 'Stall #12, Sabzi Mandi Market Road' },
  shopPhone: { type: String, default: '+91 98765 43210' }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
