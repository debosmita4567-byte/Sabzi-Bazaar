import React from 'react';
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell
} from 'recharts';

const STATUS_COLORS = ['#3B6919', '#EA7A2F', '#DC2626', '#8B5CF6'];

export default function AnalyticsCharts({ analytics }) {
  if (!analytics) {
    return (
      <div className="p-8 text-center text-xs text-[#6B7860] bg-white rounded-3xl border border-[#E4DEC9] shadow-xs">
        Loading sales &amp; inventory charts from MongoDB...
      </div>
    );
  }

  const { kpis = {}, dailySales = [], weeklySales = [], monthlyFinancials = [], mostSelling = [], leastSelling = [], availableStockChart = [], wastageChart = [] } = analytics;
  const statusPie = Object.entries(kpis.statusSummary || {}).map(([name, value]) => ({ name, value }));

  const tooltipStyle = { backgroundColor: '#FFFDF8', borderColor: '#E4DEC9', borderRadius: 12, fontSize: 11, color: '#1F2D16' };

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        <div className="bg-white border border-[#E4DEC9] rounded-2xl p-3.5 shadow-xs">
          <span className="text-[#6B7860] block font-medium">Today&apos;s Orders</span>
          <span className="text-xl font-extrabold text-[#1F2D16] font-mono">{kpis.todayOrdersCount || 0}</span>
        </div>
        <div className="bg-[#EAF4E2] border border-[#C3DEB0] rounded-2xl p-3.5 shadow-xs">
          <span className="text-[#2E5614] block font-medium">Today&apos;s Sales</span>
          <span className="text-xl font-extrabold text-[#2E5614] font-mono">₹{(kpis.todaySales || 0).toFixed(0)}</span>
        </div>
        <div className="bg-white border border-[#E4DEC9] rounded-2xl p-3.5 shadow-xs">
          <span className="text-[#6B7860] block font-medium">6M Revenue</span>
          <span className="text-xl font-extrabold text-[#3B6919] font-mono">₹{(kpis.totalRevenue6m || 0).toFixed(0)}</span>
        </div>
        <div className="bg-[#FFF6EB] border border-[#ECCFA8] rounded-2xl p-3.5 shadow-xs">
          <span className="text-[#9A4D0D] block font-medium">Purchase Expenses</span>
          <span className="text-xl font-extrabold text-[#C25E16] font-mono">₹{(kpis.totalPurchaseExpenses6m || 0).toFixed(0)}</span>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3.5 shadow-xs">
          <span className="text-rose-700 block font-medium">30D Wastage Loss</span>
          <span className="text-xl font-extrabold text-rose-700 font-mono">₹{(kpis.totalWastageLoss30d || 0).toFixed(0)}</span>
        </div>
      </div>

      {/* Row 1: Daily Sales & Weekly Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">📈 Daily Sales (Last 14 Days)</h4>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="date" stroke="#6B7860" fontSize={10} />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="sales" name="Sales (₹)" stroke="#3B6919" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">📅 Weekly Sales (Last 6 Weeks)</h4>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="week" stroke="#6B7860" fontSize={10} />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="sales" name="Weekly Sales (₹)" fill="#EA7A2F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Monthly Revenue vs Purchase Expenses & Available Stock Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">💰 Monthly Revenue vs Purchase Expenses</h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyFinancials}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="month" stroke="#6B7860" fontSize={10} />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="revenue" name="Monthly Revenue (₹)" fill="#3B6919" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchaseExpenses" name="Purchase Expenses (₹)" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">📦 Stock Status Distribution &amp; Top Available Stock</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={68} label>
                  {statusPie.map((_, idx) => (
                    <Cell key={idx} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
              </PieChart>
            </ResponsiveContainer>

            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={availableStockChart.slice(0, 6)} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis type="number" stroke="#6B7860" fontSize={9} />
                <YAxis type="category" dataKey="name" stroke="#6B7860" fontSize={9} width={70} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="stockQty" name="Available Stock" fill="#4A7A22" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Most Selling, Least Selling & Product Wastage */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">🔥 Most-Selling Products (Qty)</h4>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mostSelling}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="name" stroke="#6B7860" fontSize={9} hide />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="qty" name="Qty Sold" fill="#3B6919" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">🧊 Least-Selling Stocked Items</h4>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leastSelling}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="name" stroke="#6B7860" fontSize={9} hide />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="qty" name="Qty Sold" fill="#8B947E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#E4DEC9] rounded-3xl p-4 shadow-xs">
          <h4 className="text-xs font-extrabold text-[#1F2D16] mb-3">🗑️ Product Wastage Loss (₹)</h4>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wastageChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ECE6D6" />
                <XAxis dataKey="name" stroke="#6B7860" fontSize={9} hide />
                <YAxis stroke="#6B7860" fontSize={10} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="loss" name="Loss (₹)" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
