const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');

// Payment Configuration & Future Razorpay Placeholder (keeps paid gateway disabled by default)
router.get('/config', (req, res) => {
  const razorpayEnabled = process.env.RAZORPAY_ENABLED === 'true' && !!process.env.RAZORPAY_KEY_ID;
  res.json({
    codEnabled: true,
    cashAtStoreEnabled: true,
    upiOnDeliveryEnabled: true,
    razorpayEnabled,
    razorpayKeyId: razorpayEnabled ? process.env.RAZORPAY_KEY_ID : null
  });
});

// Future Razorpay order hook (disabled unless explicitly configured & permitted)
router.post('/razorpay/create-order', requireAuth, (req, res) => {
  if (process.env.RAZORPAY_ENABLED !== 'true' || !process.env.RAZORPAY_KEY_ID) {
    return res.status(503).json({
      error: 'Razorpay online payments are currently disabled. Use Cash on Delivery or Cash at Store.'
    });
  }
  res.status(501).json({ error: 'Configure Razorpay signature verification keys before enabling live charges.' });
});

module.exports = router;
