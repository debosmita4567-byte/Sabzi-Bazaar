import React, { useState } from 'react';
import { apiRequest } from '../config/api';
import { requestFcmToken } from '../config/firebase';

export default function NotificationsBell({ notifications, unreadCount, onRefresh }) {
  const [open, setOpen] = useState(false);
  const [pushStatus, setPushStatus] = useState('');

  async function markRead(id) {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      onRefresh?.();
    } catch (e) {}
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      onRefresh?.();
    } catch (e) {}
  }

  async function enablePush() {
    try {
      setPushStatus('Enabling...');
      const token = await requestFcmToken();
      if (!token) {
        setPushStatus('FCM VAPID key or permission missing.');
        return;
      }
      await apiRequest('/api/auth/fcm-token', {
        method: 'POST',
        body: JSON.stringify({ token })
      });
      setPushStatus('Push alerts active!');
    } catch (err) {
      setPushStatus(err.message);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="relative px-3 py-1.5 rounded-xl bg-[#FFF6EB] hover:bg-[#FCEBD2] border border-[#ECCFA8] text-xs font-bold text-[#7C4110] flex items-center gap-1.5 transition shadow-sm"
      >
        <span>🔔</span>
        <span>Alerts</span>
        {unreadCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-[#EA7A2F] text-white font-extrabold text-[10px] font-mono">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#E4DEC9] rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="p-3 bg-[#FAF6EC] border-b border-[#E4DEC9] flex items-center justify-between text-xs">
            <span className="font-bold text-[#1F2D16]">Notifications Center</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={enablePush} className="text-[#3B6919] hover:underline font-semibold">
                📲 Enable Push
              </button>
              {unreadCount > 0 && (
                <button type="button" onClick={markAllRead} className="text-[#C25E16] hover:underline font-semibold">
                  Mark all read
                </button>
              )}
            </div>
          </div>

          {pushStatus && (
            <div className="px-3 py-1.5 bg-[#FFF6EB] text-[11px] text-[#9A4D0D] border-b border-[#F4DEC0]">
              {pushStatus}
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-[#EFEAD9]">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#7D8773]">No notifications yet.</div>
            ) : (
              notifications.map(n => (
                <div
                  key={n._id}
                  onClick={() => !n.read && markRead(n._id)}
                  className={`p-3 text-xs cursor-pointer transition ${n.read ? 'bg-white opacity-75' : 'bg-[#F3F9EE] hover:bg-[#EAF4E2]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#1F2D16]">{n.title}</span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-[#3B6919] flex-shrink-0" />}
                  </div>
                  <p className="text-[#4F5D46] text-[11px] mt-0.5">{n.message}</p>
                  <span className="text-[10px] text-[#8A947E] block mt-1">
                    {new Date(n.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
