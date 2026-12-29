const cron = require('node-cron');
const Product = require('../models/Product');
const { notifyShopkeepers } = require('../services/notificationHelper');
const { generateDailyReport } = require('../services/reportService');

async function runStockAudit(io) {
  try {
    const activeProducts = await Product.find({ inShop: true }).lean();
    const lowStock = activeProducts.filter(p => p.stockStatus === 'Low Stock');
    const outOfStock = activeProducts.filter(p => p.stockStatus === 'Out of Stock');
    const overstocked = activeProducts.filter(p => p.stockStatus === 'Overstock');

    if (outOfStock.length > 0) {
      const sample = outOfStock.slice(0, 4).map(p => p.englishName).join(', ');
      await notifyShopkeepers(io, {
        type: 'out_of_stock',
        title: `🚨 ${outOfStock.length} Out-of-Stock Products`,
        message: `${outOfStock.length} shop items are completely out of stock (${sample}${outOfStock.length > 4 ? '...' : ''}). Restock needed!`,
        meta: { count: outOfStock.length }
      });
    }

    if (lowStock.length > 0) {
      const sample = lowStock.slice(0, 4).map(p => `${p.englishName} (${p.stockQty} ${p.unit})`).join(', ');
      await notifyShopkeepers(io, {
        type: 'low_stock',
        title: `⚠️ ${lowStock.length} Low-Stock Reminders`,
        message: `Running low: ${sample}${lowStock.length > 4 ? '...' : ''}.`,
        meta: { count: lowStock.length }
      });
    }

    if (overstocked.length > 0) {
      const sample = overstocked.slice(0, 3).map(p => `${p.englishName} (${p.stockQty} ${p.unit})`).join(', ');
      await notifyShopkeepers(io, {
        type: 'overstock',
        title: `📦 ${overstocked.length} Overstocked Products`,
        message: `Check freshness/wastage risk on overstocked items: ${sample}.`,
        meta: { count: overstocked.length }
      });
    }

    return {
      checkedCount: activeProducts.length,
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      overstockedCount: overstocked.length
    };
  } catch (err) {
    console.warn('[Cron Stock Audit] Error:', err.message);
    return null;
  }
}

function startCronJobs(io) {
  // 1. Hourly automatic stock status check (runs at minute 0 of every hour)
  const stockTask = cron.schedule('0 * * * *', async () => {
    console.log('[node-cron] Running hourly automatic stock audit...');
    await runStockAudit(io);
  });

  // 2. Daily automatic stock & sales report at 23:55
  const reportTask = cron.schedule('55 23 * * *', async () => {
    console.log('[node-cron] Generating daily stock & sales report...');
    try {
      const report = await generateDailyReport();
      await notifyShopkeepers(io, {
        type: 'daily_report',
        title: `📊 Daily Report Ready (${report.reportDate})`,
        message: `Orders: ${report.totalOrders}, Sales: ₹${report.totalSales}, Low Stock: ${report.lowStockProducts.length}, Out of Stock: ${report.outOfStockProducts.length}`,
        meta: { reportDate: report.reportDate }
      });
    } catch (err) {
      console.warn('[node-cron] Daily report error:', err.message);
    }
  });

  console.log('[node-cron] Scheduled hourly stock reminders and 23:55 daily reports');
  return { stockTask, reportTask };
}

module.exports = { startCronJobs, runStockAudit };
