import React, { useState } from 'react';
import {
  isFirebaseConfigured,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  resetUserPassword
} from '../config/firebase';

export default function AuthPortal({ shopName, externalError = '', onClearExternalError }) {
  const [roleTab, setRoleTab] = useState('customer'); // 'customer' | 'shopkeeper'
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shopkeeperCode, setShopkeeperCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    onClearExternalError?.();
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await resetUserPassword(email);
        setInfo('Password reset email sent! Check your inbox.');
        setMode('login');
        return;
      }

      sessionStorage.setItem('sabzibazar_pending_role_tab', roleTab);
      sessionStorage.setItem('sabzibazar_pending_code', shopkeeperCode.trim());

      if (mode === 'register') {
        await registerWithEmail(name, email, password);
        setInfo('Account created! Verification email sent — please verify your email.');
      } else {
        await loginWithEmail(email, password);
      }
    } catch (err) {
      sessionStorage.removeItem('sabzibazar_pending_role_tab');
      sessionStorage.removeItem('sabzibazar_pending_code');
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError('');
    setInfo('');
    onClearExternalError?.();
    setLoading(true);
    try {
      sessionStorage.setItem('sabzibazar_pending_role_tab', roleTab);
      sessionStorage.setItem('sabzibazar_pending_code', shopkeeperCode.trim());
      await loginWithGoogle();
    } catch (err) {
      sessionStorage.removeItem('sabzibazar_pending_role_tab');
      sessionStorage.removeItem('sabzibazar_pending_code');
      setError(err.message || 'Google login failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[78vh] bg-[#FAF6ED] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white border border-[#E4DEC9] rounded-3xl shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#2E5614] via-[#3B6919] to-[#4A7A22] p-6 text-center">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FFF8EB] border border-[#E8D5B0] flex items-center justify-center text-3xl shadow-md mb-3">
            🧺
          </div>
          <h1 className="text-xl font-extrabold text-white">{shopName || 'Maa Durga Sabzi & Fruit Bazar'}</h1>
          <p className="text-xs text-[#E4F1D8] mt-1">
            Fresh Indian Market Portal &bull; Separate Customer &amp; Shopkeeper Accounts
          </p>
        </div>

        {!isFirebaseConfigured && (
          <div className="m-4 p-3 rounded-xl bg-[#FFF6EB] border border-[#F0C896] text-xs text-[#92400E]">
            <strong>Setup Required:</strong> Add your real Firebase config keys (<code>VITE_FIREBASE_API_KEY</code>, etc.) in <code>frontend/.env</code> and MongoDB/Firebase Admin keys in <code>backend/.env</code> to enable login.
          </div>
        )}

        {/* Role Selector */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-2 bg-[#FAF6EC] p-1.5 rounded-2xl border border-[#E4DEC9] text-xs">
            <button
              type="button"
              onClick={() => setRoleTab('customer')}
              className={`py-2 rounded-xl font-bold transition ${roleTab === 'customer' ? 'bg-[#3B6919] text-white shadow-sm' : 'text-[#54634A] hover:text-[#1F2D16]'}`}
            >
              🛒 Customer Account
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('shopkeeper')}
              className={`py-2 rounded-xl font-bold transition ${roleTab === 'shopkeeper' ? 'bg-[#EA7A2F] text-white shadow-sm' : 'text-[#54634A] hover:text-[#1F2D16]'}`}
            >
              🏪 Shopkeeper / Admin
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="px-5 pt-3 flex items-center justify-between text-xs border-b border-[#EFEAD9] pb-2 mx-5">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              className={`px-3 py-1 rounded-lg font-bold ${mode === 'login' ? 'bg-[#EAF4E2] text-[#2E5614] border border-[#C3DEB0]' : 'text-[#6A7560] hover:text-[#1F2D16]'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); setInfo(''); }}
              className={`px-3 py-1 rounded-lg font-bold ${mode === 'register' ? 'bg-[#EAF4E2] text-[#2E5614] border border-[#C3DEB0]' : 'text-[#6A7560] hover:text-[#1F2D16]'}`}
            >
              Register
            </button>
          </div>
          <button
            type="button"
            onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
            className="text-[#C25E16] hover:underline font-semibold"
          >
            Forgot Password?
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          {(error || externalError) && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {error || externalError}
            </div>
          )}
          {info && (
            <div className="p-2.5 rounded-xl bg-[#EAF4E2] border border-[#C3DEB0] text-[#2E5614] font-medium">
              {info}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-[#4B5940] mb-1 font-semibold">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Riya Sen"
                className="w-full bg-[#FAF6EC] px-3 py-2.5 rounded-xl border border-[#DFD8C2] text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
              />
            </div>
          )}

          <div>
            <label className="block text-[#4B5940] mb-1 font-semibold">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full bg-[#FAF6EC] px-3 py-2.5 rounded-xl border border-[#DFD8C2] text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <label className="block text-[#4B5940] mb-1 font-semibold">Password *</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full bg-[#FAF6EC] px-3 py-2.5 rounded-xl border border-[#DFD8C2] text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
              />
            </div>
          )}

          {roleTab === 'shopkeeper' && mode !== 'forgot' && (
            <div>
              <label className="block text-[#B85712] mb-1 font-semibold">
                Shopkeeper Access Code (if not set via INITIAL_SHOPKEEPER_EMAIL)
              </label>
              <input
                type="password"
                value={shopkeeperCode}
                onChange={e => setShopkeeperCode(e.target.value)}
                placeholder="Optional backend SHOPKEEPER_REG_CODE"
                className="w-full bg-[#FFF8EE] px-3 py-2 rounded-xl border border-[#ECCFA8] text-[#1F2D16] focus:outline-none focus:border-[#EA7A2F]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-xl font-bold text-sm text-white shadow-md transition ${
              roleTab === 'shopkeeper'
                ? 'bg-[#EA7A2F] hover:bg-[#D56922]'
                : 'bg-[#3B6919] hover:bg-[#2F5714]'
            }`}
          >
            {loading
              ? 'Please wait...'
              : mode === 'forgot'
                ? 'Send Password Reset Email'
                : mode === 'register'
                  ? `Register & Verify Email (${roleTab === 'shopkeeper' ? 'Shopkeeper' : 'Customer'})`
                  : `Sign In (${roleTab === 'shopkeeper' ? 'Shopkeeper' : 'Customer'})`}
          </button>

          {mode !== 'forgot' && (
            <button
              type="button"
              onClick={handleGoogle}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FAF6EC] hover:bg-[#F2EAD8] border border-[#DFD8C2] text-[#1F2D16] font-semibold flex items-center justify-center gap-2 transition"
            >
              <span className="font-extrabold text-[#EA7A2F]">G</span>
              <span>Continue with Google</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
