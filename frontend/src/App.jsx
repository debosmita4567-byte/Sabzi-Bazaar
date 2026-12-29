import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, createSocketConnection } from './config/api';
import {
  isFirebaseConfigured,
  listenForegroundPush,
  logoutFirebase,
  requestFcmToken,
  resendVerificationEmail,
  subscribeAuth
} from './config/firebase';
import AuthPortal from './components/AuthPortal';
import CustomerShop from './components/CustomerShop';
import VoicePOS from './components/VoicePOS';
import AdminDashboard from './components/AdminDashboard';
import NotificationsBell from './components/NotificationsBell';
import ShopCheckupModal from './components/ShopCheckupModal';

const CHECKUP_STORAGE_KEY = 'sabzibazar_shop_checkup_v1';

function getLocalDayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function readCheckupStore() {
  try {
    return JSON.parse(localStorage.getItem(CHECKUP_STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeCheckupStore(patch) {
  try {
    const next = { ...readCheckupStore(), ...patch };
    localStorage.setItem(CHECKUP_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return {};
  }
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [storeInfo, setStoreInfo] = useState({
    shopName: 'SabziBazar Fresh Produce',
    address: 'Indian Local Sabzi & Fruit Market',
    phone: '',
    email: ''
  });

  const [lang, setLang] = useState('en');
  const [shopkeeperTab, setShopkeeperTab] = useState('admin'); // 'admin' | 'voice-pos'
  const [adminSubTabRequest, setAdminSubTabRequest] = useState(null);
  const [preloadedOrder, setPreloadedOrder] = useState(null);
  const [checkupModal, setCheckupModal] = useState({ open: false, mode: 'morning', missedPreviousClose: false });
  const morningCheckedRef = useRef(false);

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [bills, setBills] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Shopkeeper-only state
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [wastageRecords, setWastageRecords] = useState([]);
  const [restockSuggestions, setRestockSuggestions] = useState([]);
  const [dailyReports, setDailyReports] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [stockHistory, setStockHistory] = useState([]);

  const [socketConnected, setSocketConnected] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [backendError, setBackendError] = useState('');
  const [authError, setAuthError] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  const socketRef = useRef(null);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 4500);
  }, []);

  const fetchPublicData = useCallback(async () => {
    try {
      const [infoRes, prodRes] = await Promise.all([
        apiRequest('/api/auth/store-info'),
        apiRequest('/api/products')
      ]);
      if (infoRes?.shopName) setStoreInfo(infoRes);
      setProducts(prodRes.products || []);
      setBackendError('');
    } catch (err) {
      setBackendError(err.message || 'Unable to connect to backend server.');
    }
  }, []);

  const fetchAuthenticatedData = useCallback(async (currentProfile) => {
    try {
      const activeProfile = currentProfile || (await apiRequest('/api/auth/me')).user;
      if (activeProfile) setProfile(activeProfile);

      const [prodRes, ordRes, billRes, notifRes] = await Promise.all([
        apiRequest('/api/products'),
        apiRequest('/api/orders'),
        apiRequest('/api/orders/bills'),
        apiRequest('/api/notifications')
      ]);

      setProducts(prodRes.products || []);
      setOrders(ordRes.orders || []);
      setBills(billRes.bills || []);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);

      if (activeProfile?.role === 'shopkeeper') {
        const [
          supRes,
          purRes,
          wasRes,
          restockRes,
          repRes,
          anaRes,
          histRes
        ] = await Promise.all([
          apiRequest('/api/suppliers'),
          apiRequest('/api/suppliers/purchases'),
          apiRequest('/api/wastage'),
          apiRequest('/api/products/restock-suggestions'),
          apiRequest('/api/analytics/daily-reports'),
          apiRequest('/api/analytics/overview'),
          apiRequest('/api/products/stock-history')
        ]);

        setSuppliers(supRes.suppliers || []);
        setPurchases(purRes.purchases || []);
        setWastageRecords(wasRes.records || []);
        setRestockSuggestions(restockRes.suggestions || []);
        setDailyReports(repRes.reports || []);
        setAnalytics(anaRes || null);
        setStockHistory(histRes.history || []);
      }

      setBackendError('');
    } catch (err) {
      setBackendError(err.message || 'Failed to sync dashboard data.');
    }
  }, []);

  const refreshAll = useCallback(async () => {
    await fetchPublicData();
    if (firebaseUser) {
      await fetchAuthenticatedData(profile);
    }
  }, [fetchPublicData, fetchAuthenticatedData, firebaseUser, profile]);

  useEffect(() => {
    fetchPublicData();
  }, [fetchPublicData]);

  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      if (user) {
        const pendingRoleTab = sessionStorage.getItem('sabzibazar_pending_role_tab');
        const pendingCode = sessionStorage.getItem('sabzibazar_pending_code') || '';
        sessionStorage.removeItem('sabzibazar_pending_role_tab');
        sessionStorage.removeItem('sabzibazar_pending_code');

        try {
          let me = await apiRequest('/api/auth/me');

          if (pendingRoleTab === 'shopkeeper' && me.user?.role !== 'shopkeeper') {
            try {
              const claimed = await apiRequest('/api/auth/claim-shopkeeper', {
                method: 'POST',
                body: JSON.stringify({ code: pendingCode })
              });
              if (claimed?.user) me = claimed;
            } catch {
              // Claim failed (user is not INITIAL_SHOPKEEPER_EMAIL and code did not match)
            }

            if (me.user?.role !== 'shopkeeper') {
              await logoutFirebase();
              setAuthError('This account is registered as a Customer and cannot access the Shopkeeper Admin portal. Please use the Customer Account tab.');
              setFirebaseUser(null);
              setProfile(null);
              setAuthReady(true);
              return;
            }
          }

          setAuthError('');
          setFirebaseUser(user);
          setProfile(me.user);
          setAuthReady(true);
          await fetchAuthenticatedData(me.user);
        } catch (err) {
          setFirebaseUser(user);
          setAuthReady(true);
          setBackendError(err.message || 'Authenticated but failed to reach MongoDB backend.');
        }
      } else {
        setFirebaseUser(null);
        setAuthReady(true);
        setProfile(null);
        setOrders([]);
        setBills([]);
        setNotifications([]);
        setUnreadCount(0);
        setSuppliers([]);
        setPurchases([]);
        setWastageRecords([]);
        setRestockSuggestions([]);
        setDailyReports([]);
        setAnalytics(null);
        setStockHistory([]);
      }
    });
    return () => unsub();
  }, [fetchAuthenticatedData]);

  // Socket.IO & Foreground FCM notifications
  useEffect(() => {
    if (!firebaseUser || !profile) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocketConnected(false);
      }
      return undefined;
    }

    let cancelled = false;
    let fcmUnsub = () => {};

    (async () => {
      try {
        const socket = await createSocketConnection();
        if (cancelled) {
          socket.disconnect();
          return;
        }
        socketRef.current = socket;
        socket.on('connect', () => setSocketConnected(true));
        socket.on('disconnect', () => setSocketConnected(false));
        socket.on('stock:updated', () => fetchAuthenticatedData(profile));
        socket.on('order:created', (payload) => {
          showToast(`New order ${payload?.orderNumber || ''} received!`);
          fetchAuthenticatedData(profile);
        });
        socket.on('order:statusUpdated', (payload) => {
          showToast(`Order ${payload?.orderNumber || ''} -> ${payload?.status || 'updated'}`);
          fetchAuthenticatedData(profile);
        });
        socket.on('notification:new', (payload) => {
          if (payload?.title) showToast(`${payload.title}: ${payload.message || ''}`);
          fetchAuthenticatedData(profile);
        });
      } catch {
        setSocketConnected(false);
      }

      try {
        fcmUnsub = await listenForegroundPush((payload) => {
          const title = payload?.notification?.title || 'Notification';
          const body = payload?.notification?.body || '';
          showToast(`${title}${body ? `: ${body}` : ''}`);
          fetchAuthenticatedData(profile);
        });
      } catch {
        // Ignore if FCM unsupported or unconfigured
      }
    })();

    return () => {
      cancelled = true;
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      if (typeof fcmUnsub === 'function') fcmUnsub();
    };
  }, [firebaseUser, profile, fetchAuthenticatedData, showToast]);

  async function handleEnablePush() {
    try {
      const token = await requestFcmToken();
      if (!token) {
        showToast('Push notifications require browser permission and VITE_FIREBASE_VAPID_KEY in frontend/.env.');
        return;
      }
      await apiRequest('/api/auth/fcm-token', {
        method: 'POST',
        body: JSON.stringify({ token })
      });
      showToast('Push notifications enabled for this device.');
    } catch (err) {
      showToast(err.message || 'Could not enable push notifications.');
    }
  }

  async function handleResendVerification() {
    setVerifyBusy(true);
    try {
      await resendVerificationEmail();
      showToast('Verification email sent. Check your inbox.');
    } catch (err) {
      showToast(err.message);
    } finally {
      setVerifyBusy(false);
    }
  }

  async function handleCheckVerified() {
    if (!firebaseUser) return;
    setVerifyBusy(true);
    try {
      await firebaseUser.reload();
      await fetchAuthenticatedData(profile);
      showToast(firebaseUser.emailVerified ? 'Email verified!' : 'Still unverified. Click the link in your email.');
    } catch (err) {
      showToast(err.message);
    } finally {
      setVerifyBusy(false);
    }
  }

  function handleLoadOrderIntoPOS(order) {
    setPreloadedOrder(order);
    setShopkeeperTab('voice-pos');
  }

  const isShopkeeper = profile?.role === 'shopkeeper';

  // Next-day reminder if yesterday closed hurriedly OR shopkeeper setup/pricing still incomplete today
  useEffect(() => {
    if (!firebaseUser || !isShopkeeper || products.length === 0 || morningCheckedRef.current) return;
    morningCheckedRef.current = true;

    const today = getLocalDayKey();
    const state = readCheckupStore();
    const missedPrev = !!(state.lastActiveDate && state.lastActiveDate !== today && state.lastReviewedDate !== state.lastActiveDate);
    const inShop = products.filter(p => p.inShop);
    const needsSetup = inShop.length === 0 || inShop.some(p => !(Number(p.price) > 0));

    writeCheckupStore({ lastActiveDate: today });

    if (state.morningDismissedDate !== today && (missedPrev || (needsSetup && state.lastReviewedDate !== today))) {
      setCheckupModal({ open: true, mode: 'morning', missedPreviousClose: missedPrev });
    }
  }, [firebaseUser, isShopkeeper, products]);

  function handleLogoutClick() {
    if (isShopkeeper) {
      const today = getLocalDayKey();
      const state = readCheckupStore();
      if (state.lastReviewedDate !== today) {
        setCheckupModal({ open: true, mode: 'closing', missedPreviousClose: false });
        return;
      }
    }
    logoutFirebase();
  }

  function handleCloseShopButton() {
    setCheckupModal({ open: true, mode: 'closing', missedPreviousClose: false });
  }

  function handleMarkCheckedAndClose() {
    const today = getLocalDayKey();
    writeCheckupStore({ lastActiveDate: today, lastReviewedDate: today, morningDismissedDate: today });
    setCheckupModal({ open: false, mode: 'closing', missedPreviousClose: false });
    logoutFirebase();
  }

  function handleQuickCloseWithoutCheck() {
    // Deliberately does NOT mark lastReviewedDate = today so next day triggers reminder
    setCheckupModal({ open: false, mode: 'closing', missedPreviousClose: false });
    logoutFirebase();
  }

  function handleDismissMorningReminder() {
    writeCheckupStore({ morningDismissedDate: getLocalDayKey() });
    setCheckupModal(prev => ({ ...prev, open: false }));
  }

  function handleNavigateFromCheckup(targetTab) {
    setShopkeeperTab('admin');
    setAdminSubTabRequest({ tab: targetTab, ts: Date.now() });
    if (checkupModal.mode === 'morning') {
      writeCheckupStore({ morningDismissedDate: getLocalDayKey() });
    }
    setCheckupModal(prev => ({ ...prev, open: false }));
  }

  return (
    <div className="min-h-screen bg-[#FAF6ED] text-[#1F2D16]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#E4DEC9] bg-[#FFFDF8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF6EB] border border-[#ECCFA8] text-xl shadow-xs">
              🧺
            </div>
            <div>
              <h1 className="text-base font-extrabold text-[#1F2D16] sm:text-lg">{storeInfo.shopName}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7860]">
                <span>{storeInfo.address}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4E2] border border-[#C3DEB0] px-2 py-0.5 font-semibold text-[#2E5614]">
                  <span className={`h-2 w-2 rounded-full ${socketConnected ? 'bg-[#3B6919]' : 'bg-stone-400'}`} />
                  {socketConnected ? 'Live Sync On' : 'Offline Sync'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <div className="flex rounded-xl border border-[#E4DEC9] bg-[#FAF6EC] p-0.5 text-xs font-semibold">
              {[
                { code: 'en', label: 'EN' },
                { code: 'bn', label: 'বাংলা' },
                { code: 'hi', label: 'हिन्दी' }
              ].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    lang === l.code ? 'bg-[#3B6919] text-white shadow-xs' : 'text-[#4B5940] hover:text-[#1F2D16]'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            {firebaseUser && (
              <>
                <button
                  type="button"
                  onClick={handleEnablePush}
                  className="rounded-xl border border-[#DFD8C2] bg-white px-3 py-1.5 text-xs font-semibold text-[#2E5614] hover:bg-[#FAF6EC] transition"
                  title="Enable Firebase Cloud Messaging browser notifications"
                >
                  Enable Alerts
                </button>

                <NotificationsBell
                  notifications={notifications}
                  unreadCount={unreadCount}
                  onRefresh={refreshAll}
                />

                <div className="hidden items-center gap-2 rounded-xl border border-[#E4DEC9] bg-[#FAF6EC] px-2.5 py-1 sm:flex">
                  <span
                    className={`rounded-lg px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      isShopkeeper ? 'bg-[#FDE6C9] text-[#9A4D0D]' : 'bg-[#EAF4E2] text-[#2E5614]'
                    }`}
                  >
                    {profile?.role || 'customer'}
                  </span>
                  <span className="max-w-[140px] truncate text-xs font-semibold text-[#1F2D16]">
                    {profile?.name || firebaseUser.displayName || firebaseUser.email}
                  </span>
                </div>

                {isShopkeeper && (
                  <button
                    type="button"
                    onClick={handleCloseShopButton}
                    className="rounded-xl border border-[#C3DEB0] bg-[#EAF4E2] px-3 py-1.5 text-xs font-bold text-[#2E5614] hover:bg-[#DCEAD0] transition"
                    title="Review today's items, stock, bills & customer orders before shutting down"
                  >
                    🔒 Close Shop
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogoutClick}
                  className="rounded-xl border border-[#F4C48E] bg-[#FFF5EC] px-3 py-1.5 text-xs font-bold text-[#B85712] hover:bg-[#FDE6C9] transition"
                >
                  Logout
                </button>
              </>
            )}
          </div>
        </div>

        {/* Shopkeeper Navigation Strip */}
        {firebaseUser && isShopkeeper && (
          <div className="border-t border-[#EFEAD9] bg-[#FAF6EC] px-4 py-2">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShopkeeperTab('admin')}
                className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                  shopkeeperTab === 'admin'
                    ? 'bg-[#3B6919] text-white shadow-sm'
                    : 'bg-white text-[#3C4A32] ring-1 ring-[#E4DEC9] hover:bg-[#F2EAD8]'
                }`}
              >
                Admin Dashboard (Stock, Orders, Suppliers, Analytics)
              </button>
              <button
                type="button"
                onClick={() => setShopkeeperTab('voice-pos')}
                className={`rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                  shopkeeperTab === 'voice-pos'
                    ? 'bg-[#3B6919] text-white shadow-sm'
                    : 'bg-white text-[#3C4A32] ring-1 ring-[#E4DEC9] hover:bg-[#F2EAD8]'
                }`}
              >
                Voice Assistant & Smart POS Billing
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Banners */}
      <div className="mx-auto max-w-7xl px-4 pt-3 space-y-2">
        {!isFirebaseConfigured && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Setup required:</strong> Firebase config is missing in <code>frontend/.env</code>. Copy{' '}
            <code>frontend/.env.example</code> to <code>frontend/.env</code> and add your Firebase Web SDK keys to
            enable Customer &amp; Shopkeeper login.
          </div>
        )}

        {backendError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            <strong>Backend Notice:</strong> {backendError}
          </div>
        )}

        {firebaseUser && !firebaseUser.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <span>
              Your email (<strong>{firebaseUser.email}</strong>) is not verified yet. Please check your inbox and verify
              your account.
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleResendVerification}
                className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                Resend Verification
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleCheckVerified}
                className="rounded-lg border border-amber-400 bg-white px-3 py-1 font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                I Verified My Email
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-5">
        {!authReady ? (
          <div className="flex h-64 items-center justify-center text-sm font-medium text-slate-500">
            Initializing SabziBazar session...
          </div>
        ) : !firebaseUser ? (
          <AuthPortal
            shopName={storeInfo.shopName}
            externalError={authError}
            onClearExternalError={() => setAuthError('')}
          />
        ) : isShopkeeper ? (
          shopkeeperTab === 'voice-pos' ? (
            <VoicePOS
              products={products}
              lang={lang}
              preloadedOrder={preloadedOrder}
              onClearPreload={() => setPreloadedOrder(null)}
              onRefreshAll={refreshAll}
            />
          ) : (
            <AdminDashboard
              products={products}
              orders={orders}
              bills={bills}
              suppliers={suppliers}
              purchases={purchases}
              wastageRecords={wastageRecords}
              restockSuggestions={restockSuggestions}
              dailyReports={dailyReports}
              analytics={analytics}
              stockHistory={stockHistory}
              requestedTab={adminSubTabRequest}
              onLoadOrderIntoPOS={handleLoadOrderIntoPOS}
              onRefreshAll={refreshAll}
            />
          )
        ) : (
          <CustomerShop
            products={products}
            orders={orders}
            bills={bills}
            profile={profile}
            storeInfo={storeInfo}
            onRefreshAll={refreshAll}
          />
        )}
      </main>

      {isShopkeeper && (
        <ShopCheckupModal
          open={checkupModal.open}
          mode={checkupModal.mode}
          missedPreviousClose={checkupModal.missedPreviousClose}
          products={products}
          orders={orders}
          bills={bills}
          onNavigateAdmin={handleNavigateFromCheckup}
          onMarkCheckedAndClose={handleMarkCheckedAndClose}
          onQuickCloseWithoutCheck={handleQuickCloseWithoutCheck}
          onDismissMorning={handleDismissMorningReminder}
          onRefreshAll={refreshAll}
        />
      )}

      {/* Floating Toast */}
      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl bg-[#2E5614] border border-[#C3DEB0] px-4 py-3 text-xs font-semibold text-white shadow-lg">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
