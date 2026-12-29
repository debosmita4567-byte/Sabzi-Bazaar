import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '../config/api';

function StarRow({ value, onSelect, size = 'text-base', readonly = false }) {
  return (
    <div className="inline-flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(star => {
        const filled = star <= Math.round(value);
        if (readonly) {
          return (
            <span
              key={star}
              className={`${size} leading-none ${star <= value ? 'text-[#EA7A2F]' : 'text-[#DED6C1]'}`}
            >
              ★
            </span>
          );
        }
        return (
          <button
            key={star}
            type="button"
            onClick={() => onSelect?.(star)}
            aria-label={`Rate ${star} stars`}
            className={`${size} leading-none transition-transform hover:scale-110 ${
              filled ? 'text-[#EA7A2F]' : 'text-[#D6CEB8]'
            }`}
          >
            ★
          </button>
        );
      })}
    </div>
  );
}

export default function ProductDetailModal({
  product,
  inCart,
  onAddToCart,
  onStepCartQty,
  onClose,
  onProductUpdated,
}) {
  const galleryRef = useRef(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [reviewState, setReviewState] = useState({
    loading: true,
    ratingAvg: product?.ratingAvg || 0,
    ratingCount: product?.ratingCount || 0,
    reviews: [],
    eligibleOrders: [],
    deliveredCount: 0,
    alreadyReviewedCount: 0,
  });
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Build ordered unique list of images starting with primary imageUrl
  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list = [];
    const seen = new Set();
    const pushUrl = (u) => {
      const clean = (u || '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    };
    pushUrl(product.imageUrl);
    for (const img of product.images || []) {
      pushUrl(img?.url);
    }
    return list;
  }, [product]);

  // Reset gallery to first image whenever a different product is opened
  useEffect(() => {
    setActiveSlide(0);
    if (galleryRef.current) {
      galleryRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [product?._id]);

  // Lock background scroll & close on Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function loadReviews() {
    if (!product?.productId) return;
    setReviewState(prev => ({ ...prev, loading: true }));
    try {
      const data = await apiRequest(`/api/reviews/products/${encodeURIComponent(product.productId)}`);
      setReviewState({
        loading: false,
        ratingAvg: data.ratingAvg || 0,
        ratingCount: data.ratingCount || 0,
        reviews: data.reviews || [],
        eligibleOrders: data.eligibleOrders || [],
        deliveredCount: data.deliveredCount || 0,
        alreadyReviewedCount: data.alreadyReviewedCount || 0,
      });
      if (data.eligibleOrders?.length) {
        setSelectedOrderId(data.eligibleOrders[0]._id);
      } else {
        setSelectedOrderId('');
      }
    } catch {
      setReviewState(prev => ({ ...prev, loading: false }));
    }
  }

  useEffect(() => {
    setFeedbackMsg('');
    setErrorMsg('');
    setCommentInput('');
    setRatingInput(5);
    loadReviews();
  }, [product?.productId]);

  if (!product) return null;

  const outOfStock = product.stockQty <= 0 || product.stockStatus === 'Out of Stock';

  function handleGalleryScroll() {
    const el = galleryRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeSlide) setActiveSlide(idx);
  }

  function goToSlide(idx) {
    const el = galleryRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(galleryImages.length - 1, idx));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setActiveSlide(clamped);
  }

  async function handleSubmitProductReview(e) {
    e.preventDefault();
    setFeedbackMsg('');
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest(`/api/reviews/products/${encodeURIComponent(product.productId)}`, {
        method: 'POST',
        body: JSON.stringify({
          orderId: selectedOrderId,
          rating: ratingInput,
          comment: commentInput.trim(),
        }),
      });
      setCommentInput('');
      setFeedbackMsg('Thank you! Your verified review has been saved.');
      onProductUpdated?.({
        ...product,
        ratingAvg: res.ratingAvg,
        ratingCount: res.ratingCount,
      });
      await loadReviews();
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  }

  const displayAvg = reviewState.ratingCount > 0 ? reviewState.ratingAvg : (product.ratingAvg || 0);
  const displayCount = reviewState.ratingCount > 0 ? reviewState.ratingCount : (product.ratingCount || 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${product.englishName} details`}
    >
      <div
        className="bg-[#FAF6ED] border border-[#E4DEC9] rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar with Simple Back & Close */}
        <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-[#E4DEC9]">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF6EC] hover:bg-[#F1EAD6] border border-[#DFD8C2] text-xs font-bold text-[#2E5614] transition"
          >
            <span>←</span>
            <span>Back to Shop</span>
          </button>

          <span className="text-[11px] font-mono text-[#758269] hidden sm:inline">
            {product.category}
          </span>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product view"
            className="px-3 py-1.5 rounded-full bg-white hover:bg-[#FFF6EB] border border-[#DFD8C2] text-xs font-bold text-[#5C462A] transition"
          >
            ✕ Close
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Upper Split: Smooth Swipe/Scroll Photo Carousel + Key Details */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Image Slider / Carousel (No zoom buttons, simple smooth swipe) */}
            <div className="md:col-span-6 space-y-2">
              <div className="relative bg-white rounded-3xl border border-[#E4DEC9] overflow-hidden shadow-xs">
                {galleryImages.length > 0 ? (
                  <div
                    ref={galleryRef}
                    onScroll={handleGalleryScroll}
                    className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
                    style={{ scrollbarWidth: 'none' }}
                  >
                    {galleryImages.map((src, idx) => (
                      <div key={src} className="w-full flex-shrink-0 snap-center aspect-[4/3] bg-[#FAF6EC] flex items-center justify-center">
                        <img
                          src={src}
                          alt={`${product.englishName} photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="w-full aspect-[4/3] bg-[#FAF6EC] flex items-center justify-center text-6xl">
                    {product.type === 'fruit' ? '🍎' : '🥦'}
                  </div>
                )}

                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => goToSlide(activeSlide - 1)}
                      disabled={activeSlide === 0}
                      aria-label="Previous photo"
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-[#DFD8C2] text-[#1F2D16] font-bold shadow flex items-center justify-center disabled:opacity-35 transition"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => goToSlide(activeSlide + 1)}
                      disabled={activeSlide === galleryImages.length - 1}
                      aria-label="Next photo"
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white border border-[#DFD8C2] text-[#1F2D16] font-bold shadow flex items-center justify-center disabled:opacity-35 transition"
                    >
                      ›
                    </button>
                  </>
                )}
              </div>

              {galleryImages.length > 1 && (
                <div className="flex items-center justify-center gap-2 pt-0.5">
                  {galleryImages.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => goToSlide(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeSlide ? 'w-6 bg-[#3B6919]' : 'w-2 bg-[#D6CEB8] hover:bg-[#B6C5A7]'
                      }`}
                    />
                  ))}
                  <span className="text-[10px] text-[#6B7860] ml-1.5 font-medium">
                    {activeSlide + 1} / {galleryImages.length} (Swipe or scroll)
                  </span>
                </div>
              )}
            </div>

            {/* Product Details & Add to Basket */}
            <div className="md:col-span-6 bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EAF4E2] text-[#2E5614] border border-[#C3DEB0] text-[10px] font-bold">
                    {product.type === 'fruit' ? '🍎 Fresh Fruit' : '🥦 Fresh Vegetable'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EC] text-[#5C462A] border border-[#E4DEC9] text-[10px] font-semibold">
                    {product.availability || 'Common'}
                  </span>
                  {product.season && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF6EB] text-[#7C4110] border border-[#ECCFA8] text-[10px] font-semibold">
                      {product.season}
                    </span>
                  )}
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold text-[#1F2D16] leading-snug">
                  {product.englishName} &ndash; {product.bengaliName}
                </h2>
                {(product.hindiName || product.transliteration) && (
                  <p className="text-xs text-[#5B6850] mt-0.5">
                    {[product.hindiName, product.transliteration].filter(Boolean).join(' • ')}
                  </p>
                )}
              </div>

              {/* Rating Summary Badge */}
              <div className="flex items-center gap-2 text-xs">
                <StarRow value={displayAvg} readonly size="text-sm" />
                {displayCount > 0 ? (
                  <span className="font-bold text-[#1F2D16]">
                    {displayAvg.toFixed(1)}{' '}
                    <span className="font-normal text-[#6B7860]">({displayCount} verified review{displayCount === 1 ? '' : 's'})</span>
                  </span>
                ) : (
                  <span className="text-[#758269]">No customer ratings yet</span>
                )}
              </div>

              {/* Price & Availability Box */}
              <div className="bg-[#FAF6EC] rounded-2xl border border-[#E4DEC9] p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#6B7860]">Price</div>
                  <div className="text-xl font-extrabold font-mono text-[#2E5614]">
                    {product.price > 0 ? `₹${product.price}/${product.unit}` : 'Market Rate'}
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${
                  outOfStock
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : product.stockStatus === 'Low Stock'
                      ? 'bg-[#FFF6EB] text-[#9A4D0D] border-[#F0C896]'
                      : 'bg-[#EAF4E2] text-[#2E5614] border-[#C3DEB0]'
                }`}>
                  {product.stockStatus} ({product.stockQty} {product.unit})
                </span>
              </div>

              {/* Varieties & Regional Info */}
              {(product.varieties?.length > 0 || product.regionalNames?.length > 0) && (
                <div className="text-xs text-[#4B5940] space-y-1 pt-0.5">
                  {product.varieties?.length > 0 && (
                    <div>
                      <span className="font-bold text-[#1F2D16]">Varieties:</span>{' '}
                      {product.varieties.join(', ')}
                    </div>
                  )}
                  {product.regionalNames?.length > 0 && (
                    <div>
                      <span className="font-bold text-[#1F2D16]">Also known as:</span>{' '}
                      {product.regionalNames.join(', ')}
                    </div>
                  )}
                </div>
              )}

              {/* Add to Basket / Stepper */}
              <div className="pt-2 border-t border-[#F0EBD9] flex items-center justify-between gap-3">
                {outOfStock || !(Number(product.price) > 0) ? (
                  <span className="text-xs font-bold text-rose-600 py-2">
                    {!(Number(product.price) > 0) ? 'Price Not Yet Set by Shopkeeper' : 'Currently Out of Stock'}
                  </span>
                ) : inCart ? (
                  <div className="w-full flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#2E5614]">In Your Basket</span>
                    <div className="inline-flex items-center bg-[#3B6919] rounded-full text-white text-sm font-bold shadow-sm">
                      <button
                        type="button"
                        onClick={() => onStepCartQty(product._id, -0.5)}
                        className="px-4 py-2 hover:bg-[#2E5614] rounded-l-full"
                      >
                        -
                      </button>
                      <span className="px-3 font-mono">{inCart.qty} {product.unit}</span>
                      <button
                        type="button"
                        onClick={() => onStepCartQty(product._id, 0.5)}
                        className="px-4 py-2 hover:bg-[#2E5614] rounded-r-full"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAddToCart(product)}
                    className="w-full py-2.5 px-4 rounded-2xl bg-[#3B6919] hover:bg-[#2E5614] text-white text-sm font-extrabold shadow-sm transition"
                  >
                    + Add to Basket
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Product Customer Reviews & Verified Buyer Form */}
          <div className="bg-white rounded-3xl border border-[#E4DEC9] p-4 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EBD9] pb-2">
              <h3 className="text-sm font-extrabold text-[#1F2D16]">
                Customer Reviews &amp; Ratings
              </h3>
              {displayCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF6EB] border border-[#ECCFA8] text-[11px] font-bold text-[#7C4110]">
                  ★ {displayAvg.toFixed(1)} out of 5 ({displayCount})
                </span>
              )}
            </div>

            {feedbackMsg && (
              <div className="p-2.5 rounded-2xl bg-[#EAF4E2] border border-[#C3DEB0] text-xs font-semibold text-[#2E5614]">
                {feedbackMsg}
              </div>
            )}
            {errorMsg && (
              <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {errorMsg}
              </div>
            )}

            {/* Verified Delivered Purchase Review Form */}
            {!reviewState.loading && reviewState.eligibleOrders.length > 0 && (
              <form onSubmit={handleSubmitProductReview} className="bg-[#FAF6EC] border border-[#E4DEC9] rounded-2xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#2E5614]">
                    Rate Your Delivered Order
                  </span>
                  {reviewState.eligibleOrders.length > 1 ? (
                    <select
                      value={selectedOrderId}
                      onChange={e => setSelectedOrderId(e.target.value)}
                      className="text-[11px] bg-white border border-[#DFD8C2] rounded-xl px-2 py-1 text-[#1F2D16]"
                    >
                      {reviewState.eligibleOrders.map(o => (
                        <option key={o._id} value={o._id}>
                          Order {o.orderNumber}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[10px] font-mono text-[#6B7860]">
                      Order {reviewState.eligibleOrders[0].orderNumber}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#4B5940] font-semibold">Your Rating:</span>
                  <StarRow value={ratingInput} onSelect={setRatingInput} size="text-xl" />
                  <span className="text-xs font-bold text-[#7C4110]">{ratingInput}/5</span>
                </div>

                <textarea
                  rows={2}
                  value={commentInput}
                  onChange={e => setCommentInput(e.target.value)}
                  maxLength={600}
                  placeholder="Share freshness or quality feedback (optional)..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#DFD8C2] text-xs text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
                />

                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] disabled:opacity-50 text-white text-xs font-bold transition"
                >
                  {submitting ? 'Submitting...' : 'Submit Product Review'}
                </button>
              </form>
            )}

            {!reviewState.loading && reviewState.eligibleOrders.length === 0 && (
              <div className="px-3 py-2 rounded-2xl bg-[#FAF6EC] border border-[#E4DEC9] text-[11px] text-[#6B7860]">
                {reviewState.deliveredCount > 0
                  ? '✓ You have already rated this item for your delivered purchase(s).'
                  : 'Only customers who have ordered and received this item can leave a rating.'}
              </div>
            )}

            {/* Existing Verified Reviews */}
            {reviewState.loading ? (
              <p className="text-xs text-[#758269] py-2">Loading reviews...</p>
            ) : reviewState.reviews.length === 0 ? (
              <p className="text-xs text-[#758269] py-2">No reviews yet. Be the first verified customer to review after delivery!</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {reviewState.reviews.map(rev => (
                  <div key={rev._id} className="bg-[#FAF6EC] border border-[#EAE2CC] rounded-2xl p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#1F2D16]">{rev.customerName}</span>
                        <span className="px-1.5 py-0.5 rounded-full bg-[#EAF4E2] text-[#2E5614] text-[9px] font-bold">
                          Verified Delivery
                        </span>
                      </div>
                      <StarRow value={rev.rating} readonly size="text-xs" />
                    </div>
                    {rev.comment && <p className="text-[#4B5940] text-xs">{rev.comment}</p>}
                    <div className="text-[10px] text-[#7D8970]">
                      {rev.orderNumber ? `${rev.orderNumber} • ` : ''}
                      {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString() : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
