import React, { useState, useEffect, useMemo, useRef } from 'react';
import { apiRequest } from '../config/api';
import { generateBillPDF } from '../utils/pdfGenerator';
import ProductDetailModal from './ProductDetailModal';
import AppRatingModal from './AppRatingModal';

export default function CustomerShop({ products, orders, bills, profile, storeInfo, onRefreshAll }) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [cart, setCart] = useState([]);
  const [showOrders, setShowOrders] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [showAppRating, setShowAppRating] = useState(false);
  const [appRatingStats, setAppRatingStats] = useState({ avg: 0, count: 0 });

  // Delivery & Checkout state
  const [deliveryType, setDeliveryType] = useState('delivery');
  const [deliverySlot, setDeliverySlot] = useState('Express (45 mins)');
  const [customerName, setCustomerName] = useState(profile?.name || '');
  const [customerPhone, setCustomerPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState(null);
  const [distanceKm, setDistanceKm] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Cash on Delivery');
  const [notes, setNotes] = useState('');
  const [saveAddressFlag, setSaveAddressFlag] = useState(true);
  const [orderMsg, setOrderMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Google Maps optional integration (only active if user places VITE_GOOGLE_MAPS_API_KEY in frontend/.env)
  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const mapContainerRef = useRef(null);
  const addressInputRef = useRef(null);
  const [mapsReady, setMapsReady] = useState(false);

  useEffect(() => {
    apiRequest('/api/reviews/app')
      .then(d => setAppRatingStats({ avg: d.avg || 0, count: d.count || 0 }))
      .catch(() => {});
  }, []);

  const activeSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return products.find(p => p._id === selectedProduct._id) || selectedProduct;
  }, [products, selectedProduct]);

  useEffect(() => {
    const def = (profile?.savedAddresses || []).find(a => a.isDefault) || (profile?.savedAddresses || [])[0];
    if (def && !address) {
      setAddress(def.address);
      if (def.lat && def.lng) setCoords({ lat: def.lat, lng: def.lng });
      if (def.distanceKm) setDistanceKm(def.distanceKm);
    }
  }, [profile]);

  useEffect(() => {
    if (!mapsApiKey || mapsReady) return;
    if (window.google?.maps) {
      setMapsReady(true);
      return;
    }
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${mapsApiKey}&libraries=places`;
    script.async = true;
    script.onload = () => setMapsReady(true);
    document.head.appendChild(script);
  }, [mapsApiKey, mapsReady]);

  useEffect(() => {
    if (!mapsReady || !window.google?.maps || !addressInputRef.current) return;
    try {
      const autocomplete = new window.google.maps.places.Autocomplete(addressInputRef.current, {
        componentRestrictions: { country: 'in' }
      });
      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace();
        if (place.formatted_address) setAddress(place.formatted_address);
        if (place.geometry?.location) {
          const lat = place.geometry.location.lat();
          const lng = place.geometry.location.lng();
          setCoords({ lat, lng });
        }
      });

      if (mapContainerRef.current) {
        const center = coords || { lat: 22.5726, lng: 88.3639 };
        const map = new window.google.maps.Map(mapContainerRef.current, { center, zoom: 14 });
        const marker = new window.google.maps.Marker({ position: center, map, draggable: true });
        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          const next = { lat: pos.lat(), lng: pos.lng() };
          setCoords(next);
          const geocoder = new window.google.maps.Geocoder();
          geocoder.geocode({ location: next }, (results, status) => {
            if (status === 'OK' && results?.[0]) {
              setAddress(results[0].formatted_address);
            }
          });
        });
      }
    } catch (e) {}
  }, [mapsReady]);

  const inShopProducts = useMemo(() => {
    return products.filter(p => p.inShop && Number(p.price) > 0);
  }, [products]);

  const availableCategories = useMemo(() => {
    return [...new Set(inShopProducts.map(p => p.category))].sort();
  }, [inShopProducts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inShopProducts.filter(p => {
      if (typeFilter !== 'all' && p.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.englishName?.toLowerCase().includes(q) ||
        p.bengaliName?.toLowerCase().includes(q) ||
        p.transliteration?.toLowerCase().includes(q) ||
        p.hindiName?.toLowerCase().includes(q) ||
        (p.regionalNames || []).some(r => r.toLowerCase().includes(q)) ||
        (p.varieties || []).some(v => v.toLowerCase().includes(q))
      );
    });
  }, [inShopProducts, search, typeFilter, categoryFilter]);

  function addToCart(product) {
    if (product.stockQty <= 0 || !(Number(product.price) > 0)) return;
    setCart(prev => {
      const existing = prev.find(c => c._id === product._id);
      if (existing) {
        if (existing.qty + 1 > product.stockQty) {
          alert(`Only ${product.stockQty} ${product.unit} available in stock!`);
          return prev;
        }
        return prev.map(c => c._id === product._id ? { ...c, qty: Math.round((c.qty + 1) * 10) / 10 } : c);
      }
      return [...prev, {
        _id: product._id,
        productId: product.productId,
        name: `${product.englishName} – ${product.bengaliName}`,
        imageUrl: product.imageUrl || '',
        type: product.type,
        qty: Math.min(1, product.stockQty),
        maxStock: product.stockQty,
        unit: product.unit || 'kg',
        unitPrice: product.price || 0
      }];
    });
  }

  function stepCartQty(id, delta) {
    setCart(prev => prev.flatMap(c => {
      if (c._id !== id) return [c];
      const liveProd = products.find(p => p._id === id);
      const maxAvail = liveProd ? liveProd.stockQty : c.maxStock;
      const next = Math.round((c.qty + delta) * 10) / 10;
      if (next <= 0) return [];
      if (next > maxAvail) {
        alert(`Only ${maxAvail} ${c.unit} available!`);
        return [c];
      }
      return [{ ...c, qty: next }];
    }));
  }

  const cartSubtotal = cart.reduce((s, c) => s + (c.qty * (c.unitPrice || 0)), 0);
  const deliveryCharges = deliveryType === 'delivery' && distanceKm > 5 ? 20 : 0;
  const finalTotal = Math.round((cartSubtotal + deliveryCharges) * 100) / 100;

  async function handlePlaceOrder(e) {
    e.preventDefault();
    if (cart.length === 0) return;
    if (deliveryType === 'delivery' && !address.trim()) {
      alert('Please enter your delivery address or select a saved address.');
      return;
    }

    setSubmitting(true);
    setOrderMsg('');
    try {
      if (deliveryType === 'delivery' && saveAddressFlag && address.trim()) {
        const alreadySaved = (profile?.savedAddresses || []).some(a => a.address === address.trim());
        if (!alreadySaved) {
          await apiRequest('/api/auth/addresses', {
            method: 'POST',
            body: JSON.stringify({
              label: 'Saved Address',
              address: address.trim(),
              lat: coords?.lat ?? null,
              lng: coords?.lng ?? null,
              distanceKm
            })
          }).catch(() => {});
        }
      }

      const data = await apiRequest('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          source: 'online',
          customerName,
          customerPhone,
          deliveryType,
          deliveryAddress: deliveryType === 'pickup' ? 'Self Pickup at Shop' : address,
          deliveryCoords: coords,
          deliveryDistanceKm: distanceKm,
          deliverySlot,
          notes,
          deliveryCharges,
          paymentMethod,
          items: cart.map(c => ({
            product: c._id,
            productId: c.productId,
            name: c.name,
            qty: c.qty,
            unit: c.unit,
            unitPrice: c.unitPrice
          }))
        })
      });

      setCart([]);
      setOrderMsg(`✅ Order ${data.order.orderNumber} (Invoice ${data.bill.invoiceNumber}) placed! Stock updated in real time.`);
      onRefreshAll?.();
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto w-full p-2 sm:p-3 space-y-4">
      {/* Leafy Sage Green Hero Banner */}
      <div className="bg-gradient-to-r from-[#2E5614] via-[#3B6919] to-[#4E8025] rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-md text-white">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF6EB] border border-[#ECCFA8] flex items-center justify-center text-2xl shadow-sm">
            🧺
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[#EAF4E2] text-[10px] font-bold tracking-wide">
              ● LIVE STOREFRONT &bull; REAL-TIME STOCK
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-white mt-1">
              {storeInfo?.shopName || 'Maa Durga Sabzi & Fruit Bazar'} &mdash; Order Fresh from Home
            </h2>
            <p className="text-xs text-[#E4F1D8] mt-0.5">
              {inShopProducts.length} items stocked &bull; Downloadable jsPDF bills &bull; Real-time delivery tracking
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAppRating(true)}
            className="px-4 py-2 rounded-2xl bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-xs font-bold text-[#7C4110] flex items-center gap-1.5 shadow-sm transition"
          >
            <span>⭐</span>
            <span>
              {appRatingStats.count > 0
                ? `App Rating ${appRatingStats.avg.toFixed(1)} (${appRatingStats.count})`
                : 'Rate App'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowOrders(v => !v)}
            className="px-4 py-2 rounded-2xl bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-xs font-bold text-[#7C4110] flex items-center gap-2 shadow-sm transition"
          >
            <span>📦</span>
            <span>{showOrders ? 'Hide My Orders & Bills' : `My Orders & Bills (${orders.length})`}</span>
          </button>
        </div>
      </div>

      {/* Customer Orders & PDF Bills Drawer */}
      {showOrders && (
        <div className="bg-white rounded-3xl border border-[#ECCFA8] p-4 space-y-3 shadow-sm">
          <h3 className="text-sm font-extrabold text-[#7C4110]">My Order History &amp; Invoices</h3>
          {orders.length === 0 ? (
            <p className="text-xs text-[#758269]">No orders placed yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto">
              {orders.map(ord => {
                const matchedBill = bills.find(b => b.orderNumber === ord.orderNumber || b.invoiceNumber === ord.invoiceNumber);
                return (
                  <div key={ord._id} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-2xl p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#1F2D16]">{ord.orderNumber} &bull; {ord.invoiceNumber}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EAF4E2] text-[#2E5614] border border-[#C3DEB0] text-[10px] font-bold">
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#4B5940]">
                      {(ord.items || []).map(i => `${i.name} (${i.qty} ${i.unit})`).join(', ')}
                    </div>
                    {ord.status === 'Delivered' && (ord.items || []).length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {(ord.items || []).map((item, idx) => {
                          const linked = products.find(p => p._id === item.product || p.productId === item.productId);
                          if (!linked) return null;
                          return (
                            <button
                              key={`${ord._id}-rate-${idx}`}
                              type="button"
                              onClick={() => setSelectedProduct(linked)}
                              className="px-2 py-0.5 rounded-full bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-[10px] font-bold text-[#7C4110] transition"
                            >
                              ⭐ Rate {linked.englishName}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-[#E4DEC9]">
                      <span className="font-mono font-bold text-[#2E5614]">₹{(ord.finalAmount || 0).toFixed(2)} ({ord.paymentStatus})</span>
                      {matchedBill && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => generateBillPDF(matchedBill, 'download')}
                            className="px-2.5 py-1 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white text-[10px] font-bold"
                          >
                            ⬇ Download PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => generateBillPDF(matchedBill, 'print')}
                            className="px-2.5 py-1 rounded-xl bg-white hover:bg-[#F2EAD8] border border-[#DFD8C2] text-[#2E5614] text-[10px] font-bold"
                          >
                            🖨️ Print
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Catalog */}
        <div className="lg:col-span-8 space-y-3">
          <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs shadow-xs">
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search vegetables/fruits (Potato, আলু, Aam, Kola...)"
              className="sm:col-span-5 bg-[#FAF6EC] px-3 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
            />
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="sm:col-span-3 bg-[#FAF6EC] px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]"
            >
              <option value="all">All Categories</option>
              {availableCategories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="sm:col-span-4 flex bg-[#FAF6EC] p-1 rounded-xl border border-[#E4DEC9] gap-1">
              {['all', 'vegetable', 'fruit'].map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`flex-1 py-1 rounded-lg font-bold capitalize transition ${typeFilter === t ? 'bg-[#3B6919] text-white shadow-xs' : 'text-[#4B5940] hover:text-[#1F2D16]'}`}
                >
                  {t === 'all' ? 'All' : t === 'vegetable' ? '🥦 Veg' : '🍎 Fruit'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredProducts.length === 0 ? (
              <div className="col-span-full bg-white rounded-2xl border border-[#E4DEC9] p-8 text-center space-y-1.5">
                <div className="text-3xl">🥬</div>
                <div className="text-sm font-extrabold text-[#1F2D16]">
                  {inShopProducts.length === 0
                    ? 'Shop Setup in Progress'
                    : 'No matching items found'}
                </div>
                <p className="text-xs text-[#6B7860] max-w-md mx-auto">
                  {inShopProducts.length === 0
                    ? 'No priced vegetables or fruits have been published yet. Items will appear here as soon as the shopkeeper selects available items and sets their prices.'
                    : 'Try clearing your search or category filter to see available items.'}
                </p>
              </div>
            ) : (
            filteredProducts.map(p => {
              const inCart = cart.find(c => c._id === p._id);
              const outOfStock = p.stockQty <= 0 || p.stockStatus === 'Out of Stock';
              return (
                <div
                  key={p._id}
                  onClick={() => setSelectedProduct(p)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedProduct(p);
                    }
                  }}
                  className="bg-white rounded-2xl border border-[#E4DEC9] hover:border-[#B6D09E] p-3.5 flex flex-col justify-between gap-2.5 shadow-xs transition cursor-pointer"
                >
                  <div>
                    <div className="flex items-start gap-3">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.englishName} className="w-14 h-14 rounded-2xl object-cover border border-[#E4DEC9] bg-[#FAF6EC] flex-shrink-0" />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-[#FAF6EC] border border-[#E4DEC9] flex items-center justify-center text-2xl flex-shrink-0">
                          {p.type === 'fruit' ? '🍎' : '🥦'}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-extrabold text-[#1F2D16] leading-snug">
                          {p.englishName} &ndash; {p.bengaliName}
                        </h4>
                        <p className="text-[10px] text-[#6B7860] mt-0.5">{p.category}</p>
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${
                            outOfStock
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : p.stockStatus === 'Low Stock'
                                ? 'bg-[#FFF6EB] text-[#9A4D0D] border-[#F0C896]'
                                : 'bg-[#EAF4E2] text-[#2E5614] border-[#C3DEB0]'
                          }`}>
                            {p.stockStatus} ({p.stockQty} {p.unit})
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#F0EBD9]">
                    <span className="text-sm font-extrabold font-mono text-[#2E5614]">
                      {p.price > 0 ? `₹${p.price}/${p.unit}` : 'Market Rate'}
                    </span>

                    <div onClick={(e) => e.stopPropagation()}>
                      {outOfStock ? (
                        <span className="text-[11px] font-bold text-rose-600">Unavailable</span>
                      ) : inCart ? (
                        <div className="inline-flex items-center bg-[#3B6919] rounded-full text-white text-xs font-bold shadow-xs">
                          <button type="button" onClick={() => stepCartQty(p._id, -0.5)} className="px-2.5 py-1 hover:bg-[#2E5614] rounded-l-full">-</button>
                          <span className="px-2 font-mono">{inCart.qty}</span>
                          <button type="button" onClick={() => stepCartQty(p._id, 0.5)} className="px-2.5 py-1 hover:bg-[#2E5614] rounded-r-full">+</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="px-3.5 py-1.5 rounded-full bg-[#3B6919] hover:bg-[#2E5614] text-white text-xs font-bold shadow-xs transition"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>

        {/* Golden-Peach Cream Basket & Checkout */}
        <aside className="lg:col-span-4">
          <div className="bg-[#FDF5E4] rounded-3xl border border-[#E7D4AF] p-4 space-y-3 sticky top-20 shadow-sm">
            <div className="flex items-center justify-between border-b border-[#EAD8B4] pb-2">
              <h3 className="text-sm font-extrabold text-[#1F2D16]">🛍️ Your Basket</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-[#3B6919] text-white text-[11px] font-mono font-bold">
                {cart.length} items
              </span>
            </div>

            {orderMsg && (
              <div className="p-2.5 rounded-2xl bg-[#EAF4E2] border border-[#C3DEB0] text-xs text-[#2E5614] font-semibold">
                {orderMsg}
              </div>
            )}

            <div className="space-y-2 max-h-52 overflow-y-auto">
              {cart.length === 0 ? (
                <p className="text-xs text-[#7D735A] text-center py-6">Basket is empty. Add fresh vegetables or fruits!</p>
              ) : (
                cart.map(c => (
                  <div key={c._id} className="bg-white border border-[#E7D8B9] rounded-2xl p-2 text-xs flex items-center justify-between gap-2">
                    {c.imageUrl ? (
                      <img src={c.imageUrl} alt={c.name} className="w-9 h-9 rounded-xl object-cover border border-[#E4DEC9] flex-shrink-0" />
                    ) : (
                      <div className="w-9 h-9 rounded-xl bg-[#FAF6EC] flex items-center justify-center text-base flex-shrink-0">
                        {c.type === 'fruit' ? '🍎' : '🥦'}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#1F2D16] truncate">{c.name}</div>
                      <div className="text-[10px] text-[#6B7860]">
                        {c.qty} {c.unit} &times; ₹{c.unitPrice} = <strong className="text-[#2E5614]">₹{(c.qty * c.unitPrice).toFixed(2)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => stepCartQty(c._id, -0.5)} className="w-6 h-6 rounded-lg bg-[#FAF6EC] border border-[#DFD8C2] font-bold text-[#2E5614]">-</button>
                      <button type="button" onClick={() => stepCartQty(c._id, 0.5)} className="w-6 h-6 rounded-lg bg-[#FAF6EC] border border-[#DFD8C2] font-bold text-[#2E5614]">+</button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white rounded-2xl p-3 border border-[#E7D8B9] text-xs space-y-1">
              <div className="flex justify-between text-[#5C6650]">
                <span>Subtotal:</span>
                <span className="font-mono font-semibold">₹{cartSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#5C6650]">
                <span>Delivery Charges:</span>
                <span className="font-mono font-bold text-[#2E5614]">{deliveryCharges > 0 ? `₹${deliveryCharges}` : 'FREE'}</span>
              </div>
              <div className="flex justify-between font-extrabold text-[#2E5614] text-sm pt-1.5 border-t border-[#EFEAD9]">
                <span>Total:</span>
                <span className="font-mono">₹{finalTotal.toFixed(2)}</span>
              </div>
            </div>

            <form onSubmit={handlePlaceOrder} className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select value={deliveryType} onChange={e => setDeliveryType(e.target.value)} className="bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                  <option value="delivery">🚚 Home Delivery</option>
                  <option value="pickup">🏪 Store Pickup</option>
                </select>
                <select value={deliverySlot} onChange={e => setDeliverySlot(e.target.value)} className="bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                  <option value="Express (45 mins)">⚡ Express (45m)</option>
                  <option value="Morning (7–10 AM)">🌅 Morning 7–10</option>
                  <option value="Evening (5–8 PM)">🌆 Evening 5–8</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input type="text" required value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Name *" className="bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
                <input type="tel" required value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="Mobile *" className="bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />
              </div>

              {deliveryType === 'delivery' && (
                <div className="space-y-2">
                  {(profile?.savedAddresses || []).length > 0 && (
                    <select
                      onChange={e => {
                        const found = profile.savedAddresses.find(a => a._id === e.target.value);
                        if (found) {
                          setAddress(found.address);
                          if (found.lat && found.lng) setCoords({ lat: found.lat, lng: found.lng });
                        }
                      }}
                      className="w-full bg-white px-2.5 py-1.5 rounded-xl border border-[#DFD8C2] text-[#2E5614] font-medium"
                    >
                      <option value="">📍 Choose Saved Address...</option>
                      {profile.savedAddresses.map(a => (
                        <option key={a._id} value={a._id}>{a.label}: {a.address}</option>
                      ))}
                    </select>
                  )}

                  <input
                    ref={addressInputRef}
                    type="text"
                    value={address}
                    onChange={e => setAddress(e.target.value)}
                    placeholder="Enter Delivery Address manually *"
                    className="w-full bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]"
                  />

                  {mapsApiKey ? (
                    <div ref={mapContainerRef} className="w-full h-36 rounded-xl border border-[#DFD8C2]" />
                  ) : (
                    <p className="text-[10px] text-[#7D735A]">
                      📍 Manual &amp; Saved addresses active. (Google Maps pin/distance loads automatically if you add free-tier <code>VITE_GOOGLE_MAPS_API_KEY</code> in <code>frontend/.env</code>).
                    </p>
                  )}

                  <label className="flex items-center gap-1.5 text-[11px] text-[#4B5940]">
                    <input type="checkbox" checked={saveAddressFlag} onChange={e => setSaveAddressFlag(e.target.checked)} className="accent-[#3B6919]" />
                    <span>Save this address to my profile</span>
                  </label>
                </div>
              )}

              <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="w-full bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]">
                <option value="Cash on Delivery">💵 Cash on Delivery</option>
                <option value="Cash at Store">🏪 Cash at Store</option>
                <option value="UPI on Delivery">📱 UPI on Delivery</option>
              </select>

              <input type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Notes (e.g. fresh green coriander)" className="w-full bg-white px-2.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16]" />

              <button
                type="submit"
                disabled={submitting || cart.length === 0}
                className="w-full py-2.5 rounded-2xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold text-sm shadow-md disabled:opacity-50 transition"
              >
                {submitting ? 'Placing Order...' : '✔ Place Order'}
              </button>
            </form>
          </div>
        </aside>
      </div>

      {activeSelectedProduct && (
        <ProductDetailModal
          product={activeSelectedProduct}
          inCart={cart.find(c => c._id === activeSelectedProduct._id)}
          onAddToCart={addToCart}
          onStepCartQty={stepCartQty}
          onClose={() => setSelectedProduct(null)}
          onProductUpdated={() => onRefreshAll?.()}
        />
      )}

      <AppRatingModal
        open={showAppRating}
        onClose={() => setShowAppRating(false)}
        onStatsUpdated={setAppRatingStats}
      />
    </div>
  );
}
