import React, { useMemo, useState } from 'react';
import { apiRequest } from '../config/api';

export default function ShopCheckupModal({
  open,
  mode = 'closing', // 'closing' | 'morning'
  missedPreviousClose = false,
  products = [],
  orders = [],
  bills = [],
  onNavigateAdmin,
  onMarkCheckedAndClose,
  onQuickCloseWithoutCheck,
  onDismissMorning,
  onRefreshAll,
}) {
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportDoneMsg, setReportDoneMsg] = useState('');

  const summary = useMemo(() => {
    const inShop = products.filter(p => p.inShop);
    const pricedInShop = inShop.filter(p => Number(p.price) > 0);
    const unpricedInShop = inShop.filter(p => !(Number(p.price) > 0));
    const lowStock = inShop.filter(p => p.stockStatus === 'Low Stock');
    const outStock = inShop.filter(p => p.stockQty <= 0 || p.stockStatus === 'Out of Stock');

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = orders.filter(o => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr);
    const activeOrders = orders.filter(o => ['Pending', 'Confirmed', 'Packing', 'Out for Delivery'].includes(o.status));
    const todaySales = todayOrders
      .filter(o => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + (o.finalAmount || 0), 0);
    const todayBills = bills.filter(b => new Date(b.createdAt).toISOString().slice(0, 10) === todayStr);

    return {
      inShopCount: inShop.length,
      pricedCount: pricedInShop.length,
      unpricedCount: unpricedInShop.length,
      lowStockCount: lowStock.length,
      outStockCount: outStock.length,
      todayOrdersCount: todayOrders.length,
      activeOrdersCount: activeOrders.length,
      todaySales,
      todayBillsCount: todayBills.length,
    };
  }, [products, orders, bills]);

  if (!open) return null;

  async function handleGenerateDailyReport() {
    setGeneratingReport(true);
    setReportDoneMsg('');
    try {
      const { report } = await apiRequest('/api/analytics/daily-reports/generate', {
        method: 'POST',
        body: '{}',
      });
      setReportDoneMsg(`Daily Report saved for ${report.reportDate} (${report.totalOrders} orders, ₹${report.totalSales}).`);
      onRefreshAll?.();
    } catch (err) {
      setReportDoneMsg(`Could not generate report: ${err.message}`);
    } finally {
      setGeneratingReport(false);
    }
  }

  const isClosing = mode === 'closing';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isClosing ? 'End of Day Shop Review' : 'Daily Shop Setup Reminder'}
    >
      <div className="bg-[#FAF6ED] border border-[#E4DEC9] rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-r from-[#2E5614] via-[#3B6919] to-[#4A7A22] text-white">
          <div>
            <h3 className="text-base font-extrabold">
              {isClosing ? '🔒 End-of-Day Shop Checkup' : '🌅 Daily Shop Setup & Review Reminder'}
            </h3>
            <p className="text-xs text-[#E4F1D8]">
              {isClosing
                ? 'Please review your items, stock, bills, and customer orders before closing for today.'
                : (missedPreviousClose
                  ? 'You closed quickly last time without a final checkup — please verify today’s shop setup.'
                  : 'Welcome back! Make sure your shop items, prices, stock, and pending orders are ready for today.')}
            </p>
          </div>
          {!isClosing && (
            <button
              type="button"
              onClick={onDismissMorning}
              className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
            >
              ✕
            </button>
          )}
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Attention banner if unpriced or 0 items */}
          {(summary.inShopCount === 0 || summary.unpricedCount > 0) && (
            <div className="p-3 rounded-2xl bg-[#FFF6EB] border border-[#ECCFA8] text-[#7C4110] space-y-1">
              <div className="font-extrabold">⚠️ Customer Storefront Setup Reminder</div>
              <p>
                {summary.inShopCount === 0
                  ? 'No items are currently marked In Shop. Customers will not see any products until you select available items and set prices.'
                  : `${summary.unpricedCount} stocked item(s) still have ₹0 price and stay hidden from customers until priced.`}
              </p>
            </div>
          )}

          {/* 4-Card Checklist */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 space-y-1.5">
              <div className="font-extrabold text-[#1F2D16] flex items-center justify-between">
                <span>🥬 Items &amp; Prices</span>
                <span className="font-mono text-[#2E5614]">{summary.pricedCount}/{summary.inShopCount} priced</span>
              </div>
              <p className="text-[11px] text-[#5B6850]">
                Active in shop: {summary.inShopCount} • Need ₹ price: {summary.unpricedCount}
              </p>
              <button
                type="button"
                onClick={() => onNavigateAdmin?.('inventory')}
                className="text-[11px] font-bold text-[#3B6919] hover:underline"
              >
                Review Items &amp; Prices →
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 space-y-1.5">
              <div className="font-extrabold text-[#1F2D16] flex items-center justify-between">
                <span>📦 Stock &amp; Restocking</span>
                <span className={`font-mono ${summary.lowStockCount + summary.outStockCount > 0 ? 'text-[#C25E16]' : 'text-[#2E5614]'}`}>
                  {summary.lowStockCount} low / {summary.outStockCount} empty
                </span>
              </div>
              <p className="text-[11px] text-[#5B6850]">
                Check quantities for tomorrow’s morning market purchase.
              </p>
              <button
                type="button"
                onClick={() => onNavigateAdmin?.('restock')}
                className="text-[11px] font-bold text-[#3B6919] hover:underline"
              >
                Check Stock &amp; Restock →
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 space-y-1.5">
              <div className="font-extrabold text-[#1F2D16] flex items-center justify-between">
                <span>🛒 Customers &amp; Orders</span>
                <span className="font-mono text-[#2E5614]">{summary.activeOrdersCount} active</span>
              </div>
              <p className="text-[11px] text-[#5B6850]">
                Today&apos;s orders: {summary.todayOrdersCount} • Active pending/delivery: {summary.activeOrdersCount}
              </p>
              <button
                type="button"
                onClick={() => onNavigateAdmin?.('orders')}
                className="text-[11px] font-bold text-[#3B6919] hover:underline"
              >
                Check Customer Orders →
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 space-y-1.5">
              <div className="font-extrabold text-[#1F2D16] flex items-center justify-between">
                <span>🧾 Bills &amp; Daily Sales</span>
                <span className="font-mono text-[#2E5614]">₹{summary.todaySales.toFixed(2)}</span>
              </div>
              <p className="text-[11px] text-[#5B6850]">
                Bills generated today: {summary.todayBillsCount}
              </p>
              <button
                type="button"
                disabled={generatingReport}
                onClick={handleGenerateDailyReport}
                className="text-[11px] font-bold text-[#EA7A2F] hover:underline disabled:opacity-50"
              >
                {generatingReport ? 'Saving Daily Report...' : 'Save Today’s Daily Report →'}
              </button>
            </div>
          </div>

          {reportDoneMsg && (
            <div className="p-2.5 rounded-xl bg-[#EAF4E2] border border-[#C3DEB0] text-[#2E5614] font-semibold">
              {reportDoneMsg}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E4DEC9]">
            {isClosing ? (
              <>
                <button
                  type="button"
                  onClick={onDismissMorning}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F2EAD8] border border-[#DFD8C2] text-[#3C4A32] font-bold"
                >
                  Stay Open &amp; Review
                </button>
                <button
                  type="button"
                  onClick={onQuickCloseWithoutCheck}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-[#9A4D0D] font-bold"
                >
                  Quick Close (Remind Next Day)
                </button>
                <button
                  type="button"
                  onClick={onMarkCheckedAndClose}
                  className="px-4 py-2 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold shadow-sm"
                >
                  ✓ Everything Checked — Close Shop
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateAdmin?.('inventory')}
                  className="px-3.5 py-2 rounded-xl bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-[#7C4110] font-bold"
                >
                  Open Inventory Setup
                </button>
                <button
                  type="button"
                  onClick={onDismissMorning}
                  className="px-4 py-2 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold shadow-sm"
                >
                  ✓ Got It — Continue to Shop
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
