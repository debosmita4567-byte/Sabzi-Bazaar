import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export const isFirebaseConfigured = !!(
  firebaseConfig.apiKey &&
  firebaseConfig.authDomain &&
  firebaseConfig.projectId &&
  firebaseConfig.appId
);

let app = null;
let auth = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
}

export { auth };

export async function loginWithGoogle() {
  if (!auth) throw new Error('Firebase is not configured yet. Add VITE_FIREBASE_* keys in frontend/.env.');
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function loginWithEmail(email, password) {
  if (!auth) throw new Error('Firebase is not configured yet. Add VITE_FIREBASE_* keys in frontend/.env.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  return cred.user;
}

export async function registerWithEmail(name, email, password) {
  if (!auth) throw new Error('Firebase is not configured yet. Add VITE_FIREBASE_* keys in frontend/.env.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (name) {
    await updateProfile(cred.user, { displayName: name });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resendVerificationEmail() {
  if (!auth || !auth.currentUser) throw new Error('No logged in user.');
  await sendEmailVerification(auth.currentUser);
}

export async function resetUserPassword(email) {
  if (!auth) throw new Error('Firebase is not configured yet. Add VITE_FIREBASE_* keys in frontend/.env.');
  await sendPasswordResetEmail(auth, email);
}

export async function logoutFirebase() {
  if (auth) await signOut(auth);
}

export function subscribeAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function requestFcmToken() {
  if (!app || !import.meta.env.VITE_FIREBASE_VAPID_KEY) return null;
  const supported = await isSupported().catch(() => false);
  if (!supported || !('Notification' in window)) return null;

  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return null;

  const messaging = getMessaging(app);
  const qs = new URLSearchParams({
    apiKey: firebaseConfig.apiKey,
    projectId: firebaseConfig.projectId,
    messagingSenderId: firebaseConfig.messagingSenderId,
    appId: firebaseConfig.appId
  }).toString();

  const swReg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${qs}`);
  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: swReg
  });
  return token || null;
}

export async function listenForegroundPush(callback) {
  if (!app) return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  const messaging = getMessaging(app);
  return onMessage(messaging, callback);
}
