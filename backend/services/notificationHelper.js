const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendPushNotification } = require('../config/firebaseAdmin');

async function notifyShopkeepers(io, { type, title, message, meta = {} }) {
  try {
    const doc = await Notification.create({
      targetRole: 'shopkeeper',
      type,
      title,
      message,
      meta
    });

    if (io) {
      io.to('role:shopkeeper').emit('notification:new', doc);
    }

    const shopkeepers = await User.find({ role: 'shopkeeper', fcmTokens: { $exists: true, $ne: [] } });
    const tokens = shopkeepers.flatMap(u => u.fcmTokens || []);
    if (tokens.length > 0) {
      await sendPushNotification(tokens, { title, body: message, data: { type, ...meta } });
    }
    return doc;
  } catch (err) {
    console.warn('[Notification] shopkeeper notify warning:', err.message);
    return null;
  }
}

async function notifyCustomer(io, customerUid, { type, title, message, meta = {} }) {
  if (!customerUid || customerUid === 'walkin') return null;
  try {
    const doc = await Notification.create({
      recipientUid: customerUid,
      targetRole: 'customer',
      type,
      title,
      message,
      meta
    });

    if (io) {
      io.to(`user:${customerUid}`).emit('notification:new', doc);
    }

    const user = await User.findOne({ firebaseUid: customerUid });
    if (user && Array.isArray(user.fcmTokens) && user.fcmTokens.length > 0) {
      await sendPushNotification(user.fcmTokens, { title, body: message, data: { type, ...meta } });
    }
    return doc;
  } catch (err) {
    console.warn('[Notification] customer notify warning:', err.message);
    return null;
  }
}

module.exports = { notifyShopkeepers, notifyCustomer };
