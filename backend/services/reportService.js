const Product = require('../models/Product');
const Order = require('../models/Order');
const Purchase = require('../models/Purchase');
const Wastage = require('../models/Wastage');
const DailyReport = require('../models/DailyReport');

function getTodayDateString() {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

/**
 * Compute intelligent restocking suggestions from actual DB stock & recent 14-day sales velocity
 */
async function computeRestockSuggestions() {
  const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const recentOrders = await Order.find({
    createdAt: { $gte: twoWeeksAgo },
    status: { $ne: 'Cancelled' }
  }).lean();

  const demandMap = {};
  for (const ord of recentOrders) {
    for (const item of ord.items || []) {
      const key = item.productId || item.name;
      demandMap[key] = (demandMap[key] || 0) + (item.qty || 0);
    }
  }

  const products = await Product.find({
    $or: [
      { inShop: true },
      { stockStatus: { $in: ['Low Stock', 'Out of Stock'] } }
    ]
  }).lean();

  const suggestions = [];
  for (const p of products) {
    const sold14d = demandMap[p.productId] || demandMap[`${p.englishName} – ${p.bengaliName}`] || 0;
    const avgDailyDemand = sold14d / 14;
    const targetBuffer = Math.max(p.maxStockQty || 50, Math.ceil(avgDailyDemand * 5) + (p.minStockQty || 5));

    if (p.stockStatus === 'Out of Stock' || p.stockStatus === 'Low Stock' || (avgDailyDemand > 0 && p.stockQty < avgDailyDemand * 2)) {
      const needed = Math.max(1, Math.round((targetBuffer - p.stockQty) * 10) / 10);
      if (needed > 0) {
        suggestions.push({
          _id: p._id,
          productId: p.productId,
          name: `${p.englishName} – ${p.bengaliName}`,
          currentQty: p.stockQty,
          minStockQty: p.minStockQty,
          maxStockQty: p.maxStockQty,
          stockStatus: p.stockStatus,
          recent14DaySold: Math.round(sold14d * 10) / 10,
          suggestedBuyQty: needed,
          unit: p.unit,
          reason: sold14d > 0
            ? `High demand (${Math.round(sold14d * 10) / 10} ${p.unit} sold in 14d)`
            : `${p.stockStatus} (below min ${p.minStockQty} ${p.unit})`
        });
      }
    }
  }

  suggestions.sort((a, b) => (a.currentQty - b.currentQty) || (b.recent14DaySold - a.recent14DaySold));
  return suggestions;
}

/**
 * Generate and store DailyReport snapshot for today (or specified YYYY-MM-DD)
 */
async function generateDailyReport(dateStr = getTodayDateString()) {
  const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
  const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

  const [orders, purchases, wastages, products, restockSuggestions] = await Promise.all([
    Order.find({ createdAt: { $gte: startOfDay, $lte: endOfDay }, status: { $ne: 'Cancelled' } }).lean(),
    Purchase.find({ createdAt: { $gte: startOfDay, $lte: endOfDay } }).lean(),
    Wastage.find({ createdAt: { $gte: startOfDay, $lte: endOfDay } }).lean(),
    Product.find({ inShop: true }).lean(),
    computeRestockSuggestions()
  ]);

  const totalOrders = orders.length;
  const totalSales = Math.round(orders.reduce((s, o) => s + (o.finalAmount || 0), 0) * 100) / 100;
  const totalPurchaseExpenses = Math.round(purchases.reduce((s, p) => s + (p.totalAmount || 0), 0) * 100) / 100;
  const totalWastageLoss = Math.round(wastages.reduce((s, w) => s + (w.estimatedLoss || 0), 0) * 100) / 100;

  const lowStockProducts = products
    .filter(p => p.stockStatus === 'Low Stock')
    .map(p => ({ productId: p.productId, name: `${p.englishName} – ${p.bengaliName}`, stockQty: p.stockQty, minStockQty: p.minStockQty, unit: p.unit }));

  const outOfStockProducts = products
    .filter(p => p.stockStatus === 'Out of Stock')
    .map(p => ({ productId: p.productId, name: `${p.englishName} – ${p.bengaliName}`, unit: p.unit }));

  const overstockedProducts = products
    .filter(p => p.stockStatus === 'Overstock')
    .map(p => ({ productId: p.productId, name: `${p.englishName} – ${p.bengaliName}`, stockQty: p.stockQty, maxStockQty: p.maxStockQty, unit: p.unit }));

  const availableStockCount = products.filter(p => p.stockStatus === 'Available').length;

  const wastedProducts = wastages.map(w => ({
    productName: w.productName,
    qty: w.qty,
    unit: w.unit,
    estimatedLoss: w.estimatedLoss,
    reason: w.reason
  }));

  const report = await DailyReport.findOneAndUpdate(
    { reportDate: dateStr },
    {
      reportDate: dateStr,
      totalOrders,
      totalSales,
      totalPurchaseExpenses,
      totalWastageLoss,
      availableStockCount,
      lowStockProducts,
      outOfStockProducts,
      overstockedProducts,
      wastedProducts,
      restockSuggestions: restockSuggestions.slice(0, 30)
    },
    { upsert: true, new: true }
  );

  return report;
}

module.exports = {
  getTodayDateString,
  computeRestockSuggestions,
  generateDailyReport
};
