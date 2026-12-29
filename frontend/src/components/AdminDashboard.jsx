import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../config/api';
import { generateBillPDF } from '../utils/pdfGenerator';
import AnalyticsCharts from './AnalyticsCharts';

export default function AdminDashboard({
  products,
  orders,
  bills,
  suppliers,
  purchases,
  wastageRecords,
  restockSuggestions,
  dailyReports,
  analytics,
  stockHistory,
  requestedTab,
  onLoadOrderIntoPOS,
  onRefreshAll
}) {
  const [tab, setTab] = useState('orders'); // 'orders' | 'inventory' | 'restock' | 'suppliers' | 'wastage' | 'charts'

  useEffect(() => {
    if (requestedTab?.tab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  // New Custom Product Form
  const [newProd, setNewProd] = useState({
    englishName: '', bengaliName: '', transliteration: '', type: 'vegetable',
    category: 'Common Vegetables', availability: 'Common', unit: 'kg',
    price: 0, stockQty: 0, minStockQty: 5, maxStockQty: 100
  });

  // New Supplier & Purchase Form
  const [newSup, setNewSup] = useState({ name: '', contactPerson: '', phone: '', email: '', address: '' });
  const [purSupplierId, setPurSupplierId] = useState('');
  const [purProductId, setPurProductId] = useState('');
  const [purQty, setPurQty] = useState(10);
  const [purCost, setPurCost] = useState(25);

  // New Wastage Form
  const [wasteProductId, setWasteProductId] = useState('');
  const [wasteQty, setWasteQty] = useState(1);
  const [wasteReason, setWasteReason] = useState('Spoiled / Overripe');

  const inShopList = useMemo(() => products.filter(p => p.inShop), [products]);
  const unpricedInShop = useMemo(() => inShopList.filter(p => !(Number(p.price) > 0)), [inShopList]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(p => {
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (statusFilter !== 'all' && p.stockStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.englishName?.toLowerCase().includes(q) ||
        p.bengaliName?.toLowerCase().includes(q) ||
        p.transliteration?.toLowerCase().includes(q) ||
        p.productId?.toLowerCase().includes(q)
      );
    });
  }, [products, search, statusFilter, typeFilter]);

  async function updateOrderStatus(id, status) {
    try {
      await apiRequest(`/api/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function patchProduct(id, payload) {
    try {
      await apiRequest(`/api/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function adjustStock(id, deltaQty) {
    try {
      await apiRequest(`/api/products/${id}/stock`, {
        method: 'POST',
        body: JSON.stringify({ deltaQty, reason: 'manual_adjustment' })
      });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleImageUpload(productId, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await apiRequest(`/api/products/${productId}/image`, {
          method: 'POST',
          body: JSON.stringify({ imageBase64: reader.result })
        });
        onRefreshAll?.();
      } catch (err) {
        alert(err.message);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleDeleteImage(productId) {
    try {
      await apiRequest(`/api/products/${productId}/image`, { method: 'DELETE' });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleCreateProduct(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/products', {
        method: 'POST',
        body: JSON.stringify({ ...newProd, inShop: true })
      });
      setNewProd({
        englishName: '', bengaliName: '', transliteration: '', type: 'vegetable',
        category: 'Common Vegetables', availability: 'Common', unit: 'kg',
        price: 0, stockQty: 0, minStockQty: 5, maxStockQty: 100
      });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleAddSupplier(e) {
    e.preventDefault();
    try {
      await apiRequest('/api/suppliers', { method: 'POST', body: JSON.stringify(newSup) });
      setNewSup({ name: '', contactPerson: '', phone: '', email: '', address: '' });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleRecordPurchase(e) {
    e.preventDefault();
    if (!purSupplierId || !purProductId) return alert('Select both supplier and product.');
    try {
      await apiRequest('/api/suppliers/purchases', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: purSupplierId,
          items: [{ product: purProductId, qty: Number(purQty), costPerUnit: Number(purCost) }]
        })
      });
      alert('Purchase recorded & stock updated!');
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleRecordWastage(e) {
    e.preventDefault();
    if (!wasteProductId) return alert('Select a product.');
    try {
      await apiRequest('/api/wastage', {
        method: 'POST',
        body: JSON.stringify({ productId: wasteProductId, qty: Number(wasteQty), reason: wasteReason })
      });
      alert('Wastage deducted from stock.');
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function runAuditNow() {
    try {
      const { summary } = await apiRequest('/api/analytics/stock-audit', { method: 'POST', body: '{}' });
      alert(`Audit complete! Low Stock: ${summary.lowStockCount}, Out of Stock: ${summary.outOfStockCount}, Overstock: ${summary.overstockedCount}`);
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  async function generateReportNow() {
    try {
      await apiRequest('/api/analytics/daily-reports/generate', { method: 'POST', body: '{}' });
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div className="max-w-7xl mx-auto w-full p-2 sm:p-3 space-y-4">
      {(inShopList.length === 0 || unpricedInShop.length > 0) && (
        <div className="bg-[#FFF6EB] border border-[#ECCFA8] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
          <div className="space-y-0.5 text-[#7C4110]">
            <div className="font-extrabold text-sm">
              {inShopList.length === 0
                ? '📢 Customer Storefront Setup Required'
                : `⚠️ ${unpricedInShop.length} Stocked Item(s) Need a Price`}
            </div>
            <p>
              {inShopList.length === 0
                ? 'Customers currently see 0 items. Please mark which vegetables/fruits are present in your shop and set their ₹ prices.'
                : `Items without a ₹ price stay hidden from customers (${unpricedInShop.slice(0, 4).map(x => x.englishName).join(', ')}${unpricedInShop.length > 4 ? '...' : ''}). Enter prices so customers can order them.`}
            </p>
          </div>
          {tab !== 'inventory' && (
            <button
              type="button"
              onClick={() => setTab('inventory')}
              className="px-3.5 py-2 rounded-xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold shadow-xs transition"
            >
              Select Items &amp; Set Prices
            </button>
          )}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="bg-white rounded-2xl border border-[#E4DEC9] p-2 flex flex-wrap gap-1.5 text-xs shadow-xs">
        {[
          { id: 'orders', label: `📦 Orders & Bills (${orders.length})` },
          { id: 'inventory', label: `🥬 Inventory & Images (${products.length})` },
          { id: 'restock', label: `🔄 Restocking & Reports (${restockSuggestions.length})` },
          { id: 'suppliers', label: `🚛 Suppliers & Purchases (${suppliers.length})` },
          { id: 'wastage', label: `🗑️ Wastage (${wastageRecords.length})` },
          { id: 'charts', label: '📊 Recharts Analytics' }
        ].map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-xl font-bold transition ${tab === t.id ? 'bg-[#3B6919] text-white shadow-sm' : 'text-[#4B5940] hover:bg-[#FAF6EC]'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. ORDERS & BILLS */}
      {tab === 'orders' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">Incoming &amp; Recent Orders</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
              {orders.map(o => {
                const bill = bills.find(b => b.orderNumber === o.orderNumber || b.invoiceNumber === o.invoiceNumber);
                return (
                  <div key={o._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-2xl p-3 text-xs space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="font-mono font-bold text-[#1F2D16]">{o.orderNumber} ({o.source})</span>
                      <select
                        value={o.status}
                        onChange={e => updateOrderStatus(o._id, e.target.value)}
                        className="bg-white border border-[#C3DEB0] rounded-lg px-2 py-0.5 text-[#2E5614] font-bold"
                      >
                        {['Pending', 'Confirmed', 'Packing', 'Out for Delivery', 'Delivered', 'Cancelled'].map(st => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                    <div className="text-[#3C4A32]">
                      <strong>{o.customerName}</strong> &bull; {o.customerPhone}
                      {o.deliveryAddress && <div className="text-[11px] text-[#6B7860]">{o.deliveryAddress}</div>}
                    </div>
                    <div className="text-[11px] text-[#4B5940]">
                      {(o.items || []).map(i => `${i.name} (${i.qty} ${i.unit})`).join(', ')}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4DEC9]">
                      <span className="font-mono font-bold text-[#2E5614]">₹{(o.finalAmount || 0).toFixed(2)} ({o.paymentMethod})</span>
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => onLoadOrderIntoPOS?.(o)} className="px-2.5 py-1 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold text-[10px]">
                          🎙️ Open POS
                        </button>
                        {bill && (
                          <button type="button" onClick={() => generateBillPDF(bill, 'download')} className="px-2.5 py-1 rounded-xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold text-[10px]">
                            ⬇ PDF
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-2 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">All Previous Invoices (Customer Sales &amp; Supplier Purchases)</h3>
            <div className="overflow-x-auto max-h-64 rounded-2xl border border-[#E4DEC9]">
              <table className="w-full text-left text-xs text-[#2D3B22]">
                <thead className="bg-[#2E5614] text-white">
                  <tr>
                    <th className="p-2.5">Invoice #</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Party</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5 text-center">PDF</th>
                  </tr>
                </thead>
                <tbody className="bg-white">
                  {bills.map(b => (
                    <tr key={b._id} className="border-b border-[#EFEAD9] hover:bg-[#FAF6EC]">
                      <td className="p-2.5 font-mono font-bold text-[#1F2D16]">{b.invoiceNumber}</td>
                      <td className="p-2.5">{b.billType === 'supplier_purchase' ? 'Supplier Purchase' : 'Customer Sale'}</td>
                      <td className="p-2.5">{b.partyDetails?.name}</td>
                      <td className="p-2.5 text-right font-mono font-bold text-[#2E5614]">₹{(b.finalAmount || 0).toFixed(2)}</td>
                      <td className="p-2.5 text-center space-x-1">
                        <button type="button" onClick={() => generateBillPDF(b, 'download')} className="px-2 py-0.5 rounded-lg bg-[#3B6919] text-white text-[10px]">⬇</button>
                        <button type="button" onClick={() => generateBillPDF(b, 'print')} className="px-2 py-0.5 rounded-lg bg-[#FAF6EC] border border-[#DFD8C2] text-[#2E5614] text-[10px]">🖨️</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. INVENTORY, STOCK STATUSES & CLOUDINARY IMAGES */}
      {tab === 'inventory' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateProduct} className="bg-white rounded-3xl border border-[#E4DEC9] p-4 grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs shadow-xs">
            <h4 className="col-span-full font-extrabold text-[#1F2D16] text-sm">➕ Add New Vegetable or Fruit</h4>
            <input required value={newProd.englishName} onChange={e => setNewProd({ ...newProd, englishName: e.target.value })} placeholder="English Name *" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
            <input value={newProd.bengaliName} onChange={e => setNewProd({ ...newProd, bengaliName: e.target.value })} placeholder="Bengali Name (বাংলা)" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
            <select value={newProd.type} onChange={e => setNewProd({ ...newProd, type: e.target.value })} className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
              <option value="vegetable">🥦 Vegetable</option>
              <option value="fruit">🍎 Fruit</option>
            </select>
            <input type="number" step="any" value={newProd.price} onChange={e => setNewProd({ ...newProd, price: e.target.value })} placeholder="Price ₹" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
            <input type="number" step="any" value={newProd.stockQty} onChange={e => setNewProd({ ...newProd, stockQty: e.target.value })} placeholder="Initial Stock Qty" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
            <button type="submit" className="col-span-full sm:col-span-2 py-2 px-4 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold shadow-xs">
              Add to MongoDB Catalog
            </button>
          </form>

          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search English, বাংলা, Alu, Aam..." className="bg-[#FAF6EC] px-3 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="all">All Types</option>
                <option value="vegetable">Vegetables</option>
                <option value="fruit">Fruits</option>
              </select>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="all">All 4 Stock Statuses</option>
                <option value="Available">Available</option>
                <option value="Low Stock">Low Stock</option>
                <option value="Out of Stock">Out of Stock</option>
                <option value="Overstock">Overstock</option>
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredProducts.slice(0, 90).map(p => (
                <div key={p._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-2xl p-3 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.englishName} className="w-11 h-11 rounded-xl object-cover border border-[#DFD8C2] bg-white" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-white border border-[#DFD8C2] flex items-center justify-center text-lg">{p.type === 'fruit' ? '🍎' : '🥦'}</div>
                      )}
                      <div>
                        <div className="font-bold text-[#1F2D16]">{p.englishName} &ndash; {p.bengaliName}</div>
                        <div className="text-[10px] text-[#6B7860]">{p.productId} &bull; {p.stockStatus}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => patchProduct(p._id, { inShop: !p.inShop })}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${p.inShop ? 'bg-[#3B6919] text-white' : 'bg-white border border-[#DFD8C2] text-[#4B5940]'}`}
                    >
                      {p.inShop ? '✓ In Shop' : '+ Stock'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    <label className="text-[#5C6650] font-semibold">
                      Price ₹ {p.inShop && !(Number(p.price) > 0) && <span className="text-rose-600">*Set price</span>}
                      <input type="number" defaultValue={p.price} onBlur={e => patchProduct(p._id, { price: Number(e.target.value) || 0 })} className={`w-full bg-white border rounded-lg px-1.5 py-0.5 text-[#2E5614] font-mono font-bold ${p.inShop && !(Number(p.price) > 0) ? 'border-rose-400 bg-rose-50' : 'border-[#DFD8C2]'}`} />
                    </label>
                    <label className="text-[#5C6650] font-semibold">
                      Min Qty
                      <input type="number" defaultValue={p.minStockQty} onBlur={e => patchProduct(p._id, { minStockQty: Number(e.target.value) || 0 })} className="w-full bg-white border border-[#DFD8C2] rounded-lg px-1.5 py-0.5 text-[#1F2D16] font-mono" />
                    </label>
                    <label className="text-[#5C6650] font-semibold">
                      Max Qty
                      <input type="number" defaultValue={p.maxStockQty} onBlur={e => patchProduct(p._id, { maxStockQty: Number(e.target.value) || 0 })} className="w-full bg-white border border-[#DFD8C2] rounded-lg px-1.5 py-0.5 text-[#1F2D16] font-mono" />
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E4DEC9]">
                    <span className="font-mono text-[#1F2D16] font-bold">Stock: {p.stockQty} {p.unit}</span>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => adjustStock(p._id, -5)} className="px-2 py-0.5 rounded-lg bg-white border border-[#DFD8C2] text-[#4B5940] font-bold">-5</button>
                      <button type="button" onClick={() => adjustStock(p._id, 5)} className="px-2 py-0.5 rounded-lg bg-[#EAF4E2] border border-[#C3DEB0] text-[#2E5614] font-bold">+5</button>
                      <button type="button" onClick={() => adjustStock(p._id, 20)} className="px-2 py-0.5 rounded-lg bg-[#3B6919] text-white font-bold">+20</button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px]">
                    <label className="text-[#2E5614] font-semibold cursor-pointer hover:underline">
                      📷 Upload Image (Cloudinary)
                      <input type="file" accept="image/*" className="hidden" onChange={e => handleImageUpload(p._id, e.target.files?.[0])} />
                    </label>
                    {p.imageUrl && (
                      <button type="button" onClick={() => handleDeleteImage(p._id)} className="text-rose-600 font-semibold hover:underline">
                        Delete Img
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. RESTOCKING SUGGESTIONS & DAILY REPORTS */}
      {tab === 'restock' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div>
              <h3 className="text-sm font-extrabold text-[#1F2D16]">🔄 Smart Restocking Suggestions &amp; Scheduled Reminders</h3>
              <p className="text-xs text-[#6B7860]">Calculated from real 14-day sales velocity + Min/Max stock thresholds.</p>
            </div>
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={runAuditNow} className="px-3 py-2 rounded-xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold">
                🔔 Run Stock Audit Now
              </button>
              <button type="button" onClick={generateReportNow} className="px-3 py-2 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold">
                📊 Generate Today&apos;s Report
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-2 shadow-xs">
              <h4 className="text-xs font-extrabold text-[#B85712]">Recommended Purchases</h4>
              {restockSuggestions.length === 0 ? (
                <p className="text-xs text-[#6B7860]">No urgent restocking needed right now.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {restockSuggestions.map(s => (
                    <div key={s.productId} className="bg-[#FFF6EB] border border-[#ECCFA8] rounded-2xl p-2.5 text-xs flex justify-between items-center">
                      <div>
                        <div className="font-bold text-[#1F2D16]">{s.name}</div>
                        <div className="text-[11px] text-[#6B7860]">{s.reason}</div>
                      </div>
                      <div className="text-right">
                        <span className="text-[#2E5614] font-mono font-bold block">Buy +{s.suggestedBuyQty} {s.unit}</span>
                        <span className="text-[10px] text-rose-700 font-semibold">Now: {s.currentQty} {s.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-2 shadow-xs">
              <h4 className="text-xs font-extrabold text-[#2E5614]">Daily Stock &amp; Sales Reports</h4>
              {dailyReports.length === 0 ? (
                <p className="text-xs text-[#6B7860]">No reports generated yet. Click &quot;Generate Today&apos;s Report&quot;.</p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {dailyReports.map(r => (
                    <div key={r._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-2xl p-3 text-xs space-y-1">
                      <div className="flex justify-between font-bold text-[#1F2D16]">
                        <span>📅 {r.reportDate}</span>
                        <span className="text-[#2E5614] font-mono">Sales: ₹{(r.totalSales || 0).toFixed(2)}</span>
                      </div>
                      <div className="text-[11px] text-[#4B5940]">
                        Orders: {r.totalOrders} &bull; Purchases: ₹{r.totalPurchaseExpenses} &bull; Wastage Loss: ₹{r.totalWastageLoss}
                      </div>
                      <div className="text-[10px] text-[#9A4D0D] font-semibold">
                        Available: {r.availableStockCount} | Low Stock: {r.lowStockProducts?.length || 0} | Out of Stock: {r.outOfStockProducts?.length || 0}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. SUPPLIERS & PURCHASES */}
      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">🚛 Add Supplier</h3>
            <form onSubmit={handleAddSupplier} className="grid grid-cols-2 gap-2 text-xs">
              <input required value={newSup.name} onChange={e => setNewSup({ ...newSup, name: e.target.value })} placeholder="Supplier / Farm Name *" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <input required value={newSup.phone} onChange={e => setNewSup({ ...newSup, phone: e.target.value })} placeholder="Phone *" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <input value={newSup.contactPerson} onChange={e => setNewSup({ ...newSup, contactPerson: e.target.value })} placeholder="Contact Person" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <input value={newSup.address} onChange={e => setNewSup({ ...newSup, address: e.target.value })} placeholder="Mandi / Address" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <button type="submit" className="col-span-2 py-2 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold">Save Supplier</button>
            </form>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {suppliers.map(s => (
                <div key={s._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-xl p-2.5 text-xs flex justify-between">
                  <div>
                    <div className="font-bold text-[#1F2D16]">{s.name}</div>
                    <div className="text-[11px] text-[#6B7860]">{s.phone} &bull; {s.address}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">📥 Record Purchase &amp; Auto-Update Stock</h3>
            <form onSubmit={handleRecordPurchase} className="grid grid-cols-2 gap-2 text-xs">
              <select required value={purSupplierId} onChange={e => setPurSupplierId(e.target.value)} className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="">Select Supplier...</option>
                {suppliers.map(s => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
              <select required value={purProductId} onChange={e => setPurProductId(e.target.value)} className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="">Select Product...</option>
                {products.map(p => <option key={p._id} value={p._id}>{p.englishName} – {p.bengaliName}</option>)}
              </select>
              <input type="number" step="any" value={purQty} onChange={e => setPurQty(e.target.value)} placeholder="Qty Received" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <input type="number" step="any" value={purCost} onChange={e => setPurCost(e.target.value)} placeholder="Cost ₹/unit" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              <button type="submit" className="col-span-2 py-2 rounded-xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold">Record Purchase &amp; Add Stock</button>
            </form>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {purchases.map(pur => (
                <div key={pur._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-xl p-2.5 text-xs flex justify-between">
                  <div>
                    <div className="font-bold text-[#1F2D16]">{pur.purchaseBillNumber} &bull; {pur.supplierName}</div>
                    <div className="text-[11px] text-[#6B7860]">{(pur.items || []).map(i => `${i.name} (+${i.qty})`).join(', ')}</div>
                  </div>
                  <span className="font-mono font-bold text-[#B85712]">₹{(pur.totalAmount || 0).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. WASTAGE TRACKER & STOCK LEDGER */}
      {tab === 'wastage' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">🗑️ Record Spoiled / Damaged Produce</h3>
            <form onSubmit={handleRecordWastage} className="space-y-2 text-xs">
              <select required value={wasteProductId} onChange={e => setWasteProductId(e.target.value)} className="w-full bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="">Select Product...</option>
                {products.filter(p => p.stockQty > 0).map(p => (
                  <option key={p._id} value={p._id}>{p.englishName} – {p.bengaliName} (Stock: {p.stockQty} {p.unit})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" step="any" min="0.1" value={wasteQty} onChange={e => setWasteQty(e.target.value)} placeholder="Wasted Qty" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
                <input value={wasteReason} onChange={e => setWasteReason(e.target.value)} placeholder="Reason" className="bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              </div>
              <button type="submit" className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold">Deduct Spoiled Stock</button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {wastageRecords.map(w => (
                <div key={w._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-xl p-2 text-xs flex justify-between">
                  <div>
                    <strong className="text-[#1F2D16]">{w.productName}</strong> ({w.qty} {w.unit}) &bull; {w.reason}
                  </div>
                  <span className="font-mono font-bold text-rose-700">-₹{(w.estimatedLoss || 0).toFixed(0)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-2 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">📜 Stock Movement History</h3>
            <div className="space-y-1.5 max-h-80 overflow-y-auto text-xs">
              {stockHistory.map(h => (
                <div key={h._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-xl p-2 flex justify-between">
                  <div>
                    <span className="font-bold text-[#1F2D16]">{h.productName}</span>
                    <span className="text-[10px] text-[#6B7860] block">{h.reason} &bull; {h.note}</span>
                  </div>
                  <div className="text-right font-mono">
                    <span className={`font-bold ${h.changeQty >= 0 ? 'text-[#2E5614]' : 'text-rose-700'}`}>
                      {h.changeQty >= 0 ? `+${h.changeQty}` : h.changeQty}
                    </span>
                    <span className="text-[10px] text-[#6B7860] block">New: {h.newQty}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. RECHARTS ANALYTICS */}
      {tab === 'charts' && <AnalyticsCharts analytics={analytics} />}
    </div>
  );
}
