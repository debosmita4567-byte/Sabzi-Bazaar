const express = require('express');
const router = express.Router();
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const User = require('../models/User');

// Get current logged-in user's MongoDB profile
router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

// Update profile (name, phone, or shopkeeper store metadata)
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const { name, phone, shopName, shopAddress, shopPhone } = req.body || {};
    if (name !== undefined) req.user.name = String(name).trim() || req.user.name;
    if (phone !== undefined) req.user.phone = String(phone).trim();

    if (req.user.role === 'shopkeeper') {
      if (shopName !== undefined) req.user.shopName = String(shopName).trim() || req.user.shopName;
      if (shopAddress !== undefined) req.user.shopAddress = String(shopAddress).trim();
      if (shopPhone !== undefined) req.user.shopPhone = String(shopPhone).trim();
    }

    await req.user.save();
    res.json({ user: req.user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Optional secure role elevation for initial setup (requires matching INITIAL_SHOPKEEPER_EMAIL or SHOPKEEPER_REG_CODE)
router.post('/claim-shopkeeper', requireAuth, async (req, res) => {
  try {
    const { code } = req.body || {};
    const initialEmail = (process.env.INITIAL_SHOPKEEPER_EMAIL || '').trim().toLowerCase();
    const envCode = (process.env.SHOPKEEPER_REG_CODE || '').trim();

    const emailMatches = initialEmail && req.user.email === initialEmail;
    const codeMatches = envCode && code && String(code).trim() === envCode;

    if (!emailMatches && !codeMatches) {
      return res.status(403).json({
        error: 'Not authorized for Shopkeeper role. Configure INITIAL_SHOPKEEPER_EMAIL or SHOPKEEPER_REG_CODE in backend/.env.'
      });
    }

    req.user.role = 'shopkeeper';
    await req.user.save();
    res.json({ user: req.user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Save delivery address for customer
router.post('/addresses', requireAuth, async (req, res) => {
  try {
    const { label, address, lat, lng, distanceKm, isDefault } = req.body || {};
    if (!address || !String(address).trim()) {
      return res.status(400).json({ error: 'Address is required.' });
    }

    if (isDefault) {
      req.user.savedAddresses.forEach(a => { a.isDefault = false; });
    }

    req.user.savedAddresses.push({
      label: label || 'Home',
      address: String(address).trim(),
      lat: lat !== undefined ? Number(lat) : null,
      lng: lng !== undefined ? Number(lng) : null,
      distanceKm: distanceKm !== undefined ? Number(distanceKm) : null,
      isDefault: !!isDefault || req.user.savedAddresses.length === 0
    });

    await req.user.save();
    res.json({ savedAddresses: req.user.savedAddresses });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete saved delivery address
router.delete('/addresses/:addrId', requireAuth, async (req, res) => {
  try {
    req.user.savedAddresses = req.user.savedAddresses.filter(a => String(a._id) !== req.params.addrId);
    await req.user.save();
    res.json({ savedAddresses: req.user.savedAddresses });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Register FCM device push token
router.post('/fcm-token', requireAuth, async (req, res) => {
  try {
    const { token } = req.body || {};
    if (!token) return res.status(400).json({ error: 'FCM token is required.' });
    if (!req.user.fcmTokens.includes(token)) {
      req.user.fcmTokens.push(token);
      if (req.user.fcmTokens.length > 10) {
        req.user.fcmTokens = req.user.fcmTokens.slice(-10);
      }
      await req.user.save();
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Public store contact/shop info (for invoices and customer maps origin)
router.get('/store-info', async (req, res) => {
  try {
    const shopkeeper = await User.findOne({ role: 'shopkeeper' }).lean();
    res.json({
      shopName: shopkeeper?.shopName || 'Maa Durga Sabzi & Fruit Bazar',
      shopAddress: shopkeeper?.shopAddress || 'Stall #12, Sabzi Mandi Market Road',
      shopPhone: shopkeeper?.shopPhone || '+91 98765 43210'
    });
  } catch (err) {
    res.json({
      shopName: 'Maa Durga Sabzi & Fruit Bazar',
      shopAddress: 'Stall #12, Sabzi Mandi Market Road',
      shopPhone: '+91 98765 43210'
    });
  }
});

// Admin list customers
router.get('/customers', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const customers = await User.find({ role: 'customer' }).sort({ createdAt: -1 }).lean();
    res.json({ customers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
