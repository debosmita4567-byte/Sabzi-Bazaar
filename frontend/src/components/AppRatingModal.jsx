import React, { useEffect, useState } from 'react';
import { apiRequest } from '../config/api';

export default function AppRatingModal({ open, onClose, onStatsUpdated }) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ avg: 0, count: 0, reviews: [], myReview: null });
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function loadAppReviews() {
    setLoading(true);
    try {
      const data = await apiRequest('/api/reviews/app');
      setStats({
        avg: data.avg || 0,
        count: data.count || 0,
        reviews: data.reviews || [],
        myReview: data.myReview || null,
      });
      if (data.myReview) {
        setRating(data.myReview.rating || 5);
        setComment(data.myReview.comment || '');
      }
      onStatsUpdated?.({ avg: data.avg || 0, count: data.count || 0 });
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      setMsg('');
      setErr('');
      loadAppReviews();
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setMsg('');
    setErr('');
    setSubmitting(true);
    try {
      const data = await apiRequest('/api/reviews/app', {
        method: 'POST',
        body: JSON.stringify({ rating, comment: comment.trim() }),
      });
      setMsg(stats.myReview ? 'Your app rating has been updated!' : 'Thank you for rating SabziBazar!');
      onStatsUpdated?.({ avg: data.avg || 0, count: data.count || 0 });
      await loadAppReviews();
    } catch (error) {
      setErr(error.message || 'Could not save app rating.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rate SabziBazar Application"
    >
      <div
        className="bg-[#FAF6ED] border border-[#E4DEC9] rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-[#E4DEC9]">
          <h3 className="text-sm font-extrabold text-[#1F2D16]">
            ⭐ Application Rating &amp; Feedback
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-full bg-[#FAF6EC] hover:bg-[#FCEBD2] border border-[#DFD8C2] text-xs font-bold text-[#5C462A]"
          >
            ✕ Close
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-4">
          {/* Overall Score */}
          <div className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-[#6B7860] uppercase tracking-wider">Overall Experience</div>
              <div className="text-2xl font-extrabold text-[#2E5614] mt-0.5">
                {stats.count > 0 ? `${stats.avg.toFixed(1)} / 5.0` : 'No ratings yet'}
              </div>
              <div className="text-xs text-[#6B7860]">
                {stats.count} customer rating{stats.count === 1 ? '' : 's'}
              </div>
            </div>
            <div className="text-2xl text-[#EA7A2F] tracking-wide">
              {'★'.repeat(Math.round(stats.avg || 0))}
              <span className="text-[#DED6C1]">{'★'.repeat(5 - Math.round(stats.avg || 0))}</span>
            </div>
          </div>

          {/* Submit / Update Form */}
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-[#E4DEC9] p-3.5 space-y-2.5">
            <div className="text-xs font-extrabold text-[#1F2D16]">
              {stats.myReview ? 'Update Your App Rating' : 'Rate Your Shopping Experience'}
            </div>

            {msg && (
              <div className="p-2 rounded-xl bg-[#EAF4E2] border border-[#C3DEB0] text-xs font-semibold text-[#2E5614]">
                {msg}
              </div>
            )}
            {err && (
              <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {err}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRating(s)}
                  className={`text-2xl leading-none transition-transform hover:scale-110 ${
                    s <= rating ? 'text-[#EA7A2F]' : 'text-[#D6CEB8]'
                  }`}
                >
                  ★
                </button>
              ))}
              <span className="text-xs font-bold text-[#7C4110] ml-1">{rating}/5</span>
            </div>

            <textarea
              rows={2}
              value={comment}
              onChange={e => setComment(e.target.value)}
              maxLength={600}
              placeholder="Tell us about ordering speed, UI, or overall app experience (optional)..."
              className="w-full px-3 py-2 rounded-xl bg-[#FAF6EC] border border-[#DFD8C2] text-xs text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
            />

            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] disabled:opacity-50 text-white text-xs font-bold transition"
            >
              {submitting ? 'Saving...' : stats.myReview ? 'Update App Rating' : 'Submit App Rating'}
            </button>
          </form>

          {/* Recent Feedback */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#1F2D16]">Customer Feedback</div>
            {loading ? (
              <p className="text-xs text-[#758269]">Loading feedback...</p>
            ) : stats.reviews.length === 0 ? (
              <p className="text-xs text-[#758269]">Be the first to share feedback about this app!</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {stats.reviews.map(r => (
                  <div key={r._id} className="bg-white border border-[#E4DEC9] rounded-2xl p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#1F2D16]">{r.customerName}</span>
                      <span className="text-[#EA7A2F] font-bold">{'★'.repeat(r.rating)}</span>
                    </div>
                    {r.comment && <p className="text-[#4B5940]">{r.comment}</p>}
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
