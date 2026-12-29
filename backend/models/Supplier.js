const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  contactPerson: { type: String, default: '', trim: true },
  phone: { type: String, required: true, trim: true },
  email: { type: String, default: '', trim: true },
  address: { type: String, default: '', trim: true },
  produceSupplied: [{ type: String }],
  notes: { type: String, default: '' }
}, { timestamps: true });

module.exports = mongoose.model('Supplier', supplierSchema);
