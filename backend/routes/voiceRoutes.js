const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const Order = require('../models/Order');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const { askGeminiShopAssistant, askGeminiAudioAssistant, isConfigured } = require('../config/gemini');
const { computeRestockSuggestions } = require('../services/reportService');

// Lightweight 15-second context cache so voice calls do not repeat heavy MongoDB scans every utterance
let contextCache = { at: 0, data: null };

async function loadShopContext(messageHint = '') {
  const now = Date.now();
  let base = (contextCache.data && now - contextCache.at < 15000) ? contextCache.data : null;

  if (!base) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [inShopProducts, allOrders, restockSuggestions] = await Promise.all([
      Product.find({ inShop: true })
        .select('productId englishName bengaliName hindiName transliteration unit price stockQty minStockQty stockStatus inShop')
        .lean(),
      Order.find()
        .sort({ createdAt: -1 })
        .limit(15)
        .select('orderNumber customerName status finalAmount createdAt')
        .lean(),
      computeRestockSuggestions()
    ]);

    const todayOrders = allOrders.filter(o => new Date(o.createdAt) >= startOfToday && o.status !== 'Cancelled');
    const todaySales = Math.round(todayOrders.reduce((s, o) => s + (o.finalAmount || 0), 0) * 100) / 100;

    base = {
      inShopProducts,
      todayOrdersCount: todayOrders.length,
      todaySales,
      recentOrders: allOrders.slice(0, 8).map(o => ({
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        status: o.status,
        finalAmount: o.finalAmount
      })),
      restockSuggestions: restockSuggestions.slice(0, 12).map(s => ({
        productId: s.productId,
        name: s.name,
        currentQty: s.currentQty,
        suggestedBuyQty: s.suggestedBuyQty,
        unit: s.unit
      }))
    };
    contextCache = { at: now, data: base };
  }

  let extraProducts = [];
  const words = String(messageHint || '').toLowerCase().split(/\s+/).filter(w => w.length >= 3).slice(0, 5);
  if (words.length > 0) {
    const regexList = words.map(w => new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    extraProducts = await Product.find({
      inShop: false,
      $or: [
        { englishName: { $in: regexList } },
        { bengaliName: { $in: regexList } },
        { transliteration: { $in: regexList } },
        { hindiName: { $in: regexList } }
      ]
    })
      .limit(20)
      .select('productId englishName bengaliName hindiName transliteration unit price stockQty minStockQty stockStatus inShop')
      .lean();
  }

  const catalog = [...base.inShopProducts, ...extraProducts].map(p => ({
    productId: p.productId,
    en: p.englishName,
    bn: p.bengaliName,
    hi: p.hindiName || '',
    unit: p.unit,
    price: p.price,
    qty: p.stockQty,
    status: p.stockStatus,
    inShop: p.inShop
  }));

  return {
    todayOrdersCount: base.todayOrdersCount,
    todaySales: base.todaySales,
    recentOrders: base.recentOrders,
    restockSuggestions: base.restockSuggestions,
    catalog
  };
}

// POST /api/voice/assistant — Natural-language Shopkeeper Voice/Text Chatbot
router.post('/assistant', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const {
      message = '',
      lang = 'en',
      chatHistory = [],
      currentBill = [],
      pendingAction = null,
      awaitingPriceFor = null
    } = req.body || {};

    if (!String(message).trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }
    if (!isConfigured()) {
      return res.json({ configured: false, usedGemini: false, result: null });
    }

    const shopContext = await loadShopContext(message);
    const aiResponse = await askGeminiShopAssistant({
      message,
      lang,
      chatHistory,
      currentBill,
      pendingAction,
      awaitingPriceFor,
      shopContext
    });

    res.json(aiResponse);
  } catch (err) {
    console.warn('[Voice AI Warning]:', err.message);
    res.json({ configured: isConfigured(), usedGemini: false, fallbackReason: err.message, result: null });
  }
});

// POST /api/voice/audio — Direct Multimodal Gemini Audio Understanding (English + Bengali + Hindi in chaotic markets)
router.post('/audio', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const {
      audioBase64 = '',
      mimeType = 'audio/webm',
      lang = 'en',
      chatHistory = [],
      currentBill = [],
      pendingAction = null,
      awaitingPriceFor = null
    } = req.body || {};

    if (!String(audioBase64).trim()) {
      return res.status(400).json({ error: 'Audio data is required.' });
    }
    if (!isConfigured()) {
      return res.status(503).json({ error: 'Gemini AI audio is not configured yet.' });
    }

    // Audio may reference stocked items immediately; cache returns instant active shop context
    const shopContext = await loadShopContext('');
    const aiResponse = await askGeminiAudioAssistant({
      audioBase64,
      mimeType,
      lang,
      chatHistory,
      currentBill,
      pendingAction,
      awaitingPriceFor,
      shopContext
    });

    res.json(aiResponse);
  } catch (err) {
    console.warn('[Voice Audio Warning]:', err.message);
    res.status(500).json({ error: err.message || 'Could not process voice audio.' });
  }
});

module.exports = router;
