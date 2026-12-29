const mongoose = require('mongoose');

const dailyReportSchema = new mongoose.Schema({
  reportDate: { type: String, required: true, unique: true, index: true },
  totalOrders: { type: Number, default: 0 },
  totalSales: { type: Number, default: 0 },
  totalPurchaseExpenses: { type: Number, default: 0 },
  totalWastageLoss: { type: Number, default: 0 },
  availableStockCount: { type: Number, default: 0 },
  lowStockProducts: [{ productId: String, name: String, stockQty: Number, minStockQty: Number, unit: String }],
  outOfStockProducts: [{ productId: String, name: String, unit: String }],
  overstockedProducts: [{ productId: String, name: String, stockQty: Number, maxStockQty: Number, unit: String }],
  wastedProducts: [{ productName: String, qty: Number, unit: String, estimatedLoss: Number, reason: String }],
  restockSuggestions: [{
    productId: String,
    name: String,
    currentQty: Number,
    suggestedBuyQty: Number,
    unit: String,
    reason: String
  }]
}, { timestamps: true });

module.exports = mongoose.model('DailyReport', dailyReportSchema);
