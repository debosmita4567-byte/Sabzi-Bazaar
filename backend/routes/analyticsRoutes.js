const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Purchase = require('../models/Purchase');
const Wastage = require('../models/Wastage');
const Product = require('../models/Product');
const DailyReport = require('../models/DailyReport');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const { generateDailyReport, getTodayDateString } = require('../services/reportService');
const { runStockAudit } = require('../jobs/stockCron');

router.use(requireAuth, requireShopkeeper);

// GET /api/analytics/overview — Recharts datasets directly from MongoDB
router.get('/overview', async (req, res) => {
  try {
    const now = new Date();
    const days30Ago = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const months6Ago = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [orders, purchases, wastages, products] = await Promise.all([
      Order.find({ createdAt: { $gte: months6Ago }, status: { $ne: 'Cancelled' } }).lean(),
      Purchase.find({ createdAt: { $gte: months6Ago } }).lean(),
      Wastage.find({ createdAt: { $gte: days30Ago } }).lean(),
      Product.find({ inShop: true }).lean()
    ]);

    // 1. Daily sales (last 14 days)
    const dailyMap = {};
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
      dailyMap[d] = { date: d.slice(5), fullDate: d, sales: 0, orders: 0 };
    }
    orders.forEach(o => {
      const d = new Date(o.createdAt).toISOString().slice(0, 10);
      if (dailyMap[d]) {
        dailyMap[d].sales += o.finalAmount || 0;
        dailyMap[d].orders += 1;
      }
    });

    // 2. Weekly sales (last 6 weeks)
    const weeklyBuckets = [];
    for (let w = 5; w >= 0; w--) {
      const start = new Date(now.getTime() - (w + 1) * 7 * 86400000);
      const end = new Date(now.getTime() - w * 7 * 86400000);
      const sales = orders
        .filter(o => new Date(o.createdAt) >= start && new Date(o.createdAt) < end)
        .reduce((s, o) => s + (o.finalAmount || 0), 0);
      weeklyBuckets.push({
        week: w === 0 ? 'This Week' : `${w}w ago`,
        sales: Math.round(sales * 100) / 100
      });
    }

    // 3. Monthly sales vs Purchase expenses & Revenue (last 6 months)
    const monthMap = {};
    for (let m = 5; m >= 0; m--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      monthMap[key] = { month: label, revenue: 0, purchaseExpenses: 0, profitEstimate: 0 };
    }
    orders.forEach(o => {
      const dt = new Date(o.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap[key]) monthMap[key].revenue += o.finalAmount || 0;
    });
    purchases.forEach(p => {
      const dt = new Date(p.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap[key]) monthMap[key].purchaseExpenses += p.totalAmount || 0;
    });
    Object.values(monthMap).forEach(m => {
      m.revenue = Math.round(m.revenue * 100) / 100;
      m.purchaseExpenses = Math.round(m.purchaseExpenses * 100) / 100;
      m.profitEstimate = Math.round((m.revenue - m.purchaseExpenses) * 100) / 100;
    });

    // 4. Most & Least selling products
    const productSalesMap = {};
    orders.forEach(o => {
      (o.items || []).forEach(it => {
        const key = it.name;
        if (!productSalesMap[key]) productSalesMap[key] = { name: key, qty: 0, revenue: 0 };
        productSalesMap[key].qty += it.qty || 0;
        productSalesMap[key].revenue += it.total || 0;
      });
    });

    const soldArr = Object.values(productSalesMap).sort((a, b) => b.qty - a.qty);
    const mostSelling = soldArr.slice(0, 8);

    // Include 0-sale stocked items for least selling
    const stockedWithSales = products.map(p => {
      const fullName = `${p.englishName} – ${p.bengaliName}`;
      const found = productSalesMap[fullName];
      return {
        name: p.englishName,
        qty: found ? found.qty : (p.totalSoldQty || 0),
        stockQty: p.stockQty
      };
    }).sort((a, b) => a.qty - b.qty);
    const leastSelling = stockedWithSales.slice(0, 8);

    // 5. Available Stock top items & status breakdown
    const availableStockChart = [...products]
      .sort((a, b) => b.stockQty - a.stockQty)
      .slice(0, 10)
      .map(p => ({ name: p.englishName, stockQty: p.stockQty, minStockQty: p.minStockQty, status: p.stockStatus }));

    const statusSummary = {
      Available: products.filter(p => p.stockStatus === 'Available').length,
      'Low Stock': products.filter(p => p.stockStatus === 'Low Stock').length,
      'Out of Stock': products.filter(p => p.stockStatus === 'Out of Stock').length,
      Overstock: products.filter(p => p.stockStatus === 'Overstock').length
    };

    // 6. Product Wastage chart
    const wasteMap = {};
    wastages.forEach(w => {
      if (!wasteMap[w.productName]) wasteMap[w.productName] = { name: w.productName, qty: 0, loss: 0 };
      wasteMap[w.productName].qty += w.qty || 0;
      wasteMap[w.productName].loss += w.estimatedLoss || 0;
    });
    const wastageChart = Object.values(wasteMap).sort((a, b) => b.loss - a.loss).slice(0, 8);

    // Today KPIs
    const todayStr = getTodayDateString();
    const todayOrders = orders.filter(o => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr);
    const todaySales = Math.round(todayOrders.reduce((s, o) => s + (o.finalAmount || 0), 0) * 100) / 100;

    res.json({
      kpis: {
        todayOrdersCount: todayOrders.length,
        todaySales,
        totalRevenue6m: Math.round(orders.reduce((s, o) => s + (o.finalAmount || 0), 0) * 100) / 100,
        totalPurchaseExpenses6m: Math.round(purchases.reduce((s, p) => s + (p.totalAmount || 0), 0) * 100) / 100,
        totalWastageLoss30d: Math.round(wastages.reduce((s, w) => s + (w.estimatedLoss || 0), 0) * 100) / 100,
        statusSummary
      },
      dailySales: Object.values(dailyMap),
      weeklySales: weeklyBuckets,
      monthlyFinancials: Object.values(monthMap),
      mostSelling,
      leastSelling,
      availableStockChart,
      wastageChart
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/daily-reports', async (req, res) => {
  try {
    const reports = await DailyReport.find().sort({ reportDate: -1 }).limit(30).lean();
    res.json({ reports });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/daily-reports/generate', async (req, res) => {
  try {
    const dateStr = req.body?.date || getTodayDateString();
    const report = await generateDailyReport(dateStr);
    res.json({ report });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/stock-audit', async (req, res) => {
  try {
    const io = req.app.get('io');
    const summary = await runStockAudit(io);
    res.json({ summary });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
