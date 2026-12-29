const admin = require('firebase-admin');

let isFirebaseAdminReady = false;

function initFirebaseAdmin() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY
    ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n')
    : '';

  if (!projectId || !clientEmail || !privateKey) {
    console.warn('[Firebase Admin] Service account env vars missing — token verification & FCM push disabled until configured.');
    return false;
  }

  try {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey
        })
      });
    }
    isFirebaseAdminReady = true;
    console.log('[Firebase Admin] Initialized successfully');
    return true;
  } catch (err) {
    console.error('[Firebase Admin] Initialization error:', err.message);
    return false;
  }
}

async function verifyIdToken(token) {
  if (!isFirebaseAdminReady) {
    throw new Error('Firebase Admin SDK is not configured on the backend (.env).');
  }
  return admin.auth().verifyIdToken(token);
}

async function sendPushNotification(tokens, { title, body, data = {} }) {
  if (!isFirebaseAdminReady || !Array.isArray(tokens) || tokens.length === 0) {
    return { sent: 0, skipped: true };
  }

  const cleanTokens = [...new Set(tokens.filter(Boolean))];
  if (cleanTokens.length === 0) return { sent: 0 };

  try {
    const stringData = {};
    for (const [k, v] of Object.entries(data)) {
      stringData[k] = String(v ?? '');
    }

    const res = await admin.messaging().sendEachForMulticast({
      tokens: cleanTokens,
      notification: { title, body },
      data: stringData
    });
    return { sent: res.successCount, failed: res.failureCount };
  } catch (err) {
    console.warn('[FCM] Push notification warning:', err.message);
    return { sent: 0, error: err.message };
  }
}

module.exports = {
  initFirebaseAdmin,
  verifyIdToken,
  sendPushNotification,
  getIsReady: () => isFirebaseAdminReady
};
