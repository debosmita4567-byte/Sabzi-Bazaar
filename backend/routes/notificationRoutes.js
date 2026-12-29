const express = require('express');
const router = express.Router();
const Notification = require('../models/Notification');
const { requireAuth } = require('../middleware/auth');

router.get('/', requireAuth, async (req, res) => {
  try {
    const filter = req.user.role === 'shopkeeper'
      ? { targetRole: 'shopkeeper' }
      : { targetRole: 'customer', recipientUid: req.user.firebaseUid };

    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(60).lean();
    const unreadCount = notifications.filter(n => !n.read).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/read', requireAuth, async (req, res) => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, { read: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/read-all', requireAuth, async (req, res) => {
  try {
    const filter = req.user.role === 'shopkeeper'
      ? { targetRole: 'shopkeeper', read: false }
      : { targetRole: 'customer', recipientUid: req.user.firebaseUid, read: false };
    await Notification.updateMany(filter, { read: true });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
