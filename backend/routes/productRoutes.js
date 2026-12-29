const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const StockHistory = require('../models/StockHistory');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const { uploadProductImage, deleteProductImage } = require('../config/cloudinary');
const { notifyShopkeepers } = require('../services/notificationHelper');
const { computeRestockSuggestions } = require('../services/reportService');

// GET /api/products — Query products (supports search in English/Bengali/Transliteration/Regional)
router.get('/', async (req, res) => {
  try {
    const { inShop, type, category, availability, stockStatus, search } = req.query;
    const filter = {};
    if (inShop === 'true') filter.inShop = true;
    if (inShop === 'false') filter.inShop = false;
    if (type && type !== 'all') filter.type = type;
    if (category && category !== 'all') filter.category = category;
    if (availability && availability !== 'all') filter.availability = availability;
    if (stockStatus && stockStatus !== 'all') filter.stockStatus = stockStatus;

    if (search && String(search).trim()) {
      const q = String(search).trim();
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { productId: regex },
        { englishName: regex },
        { bengaliName: regex },
        { transliteration: regex },
        { hindiName: regex },
        { regionalNames: regex },
        { varieties: regex }
      ];
    }

    const products = await Product.find(filter).sort({ inShop: -1, englishName: 1 }).lean();
    res.json({ products });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/products/restock-suggestions (Shopkeeper)
router.get('/restock-suggestions', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const suggestions = await computeRestockSuggestions();
    res.json({ suggestions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/products/stock-history (Shopkeeper)
router.get('/stock-history', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const limit = Math.min(200, Number(req.query.limit || 80));
    const history = await StockHistory.find().sort({ createdAt: -1 }).limit(limit).lean();
    res.json({ history });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products — Create new custom produce product (Shopkeeper only)
router.post('/', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const {
      englishName, bengaliName, transliteration, hindiName,
      type = 'vegetable', category, availability = 'Common',
      season = 'Seasonal', varieties = [], regionalNames = [],
      unit = 'kg', price = 0, costPrice = 0,
      stockQty = 0, minStockQty = 5, maxStockQty = 100, inShop = true
    } = req.body || {};

    if (!englishName && !bengaliName) {
      return res.status(400).json({ error: 'English or Bengali name is required.' });
    }

    const customCount = await Product.countDocuments({ isCustom: true });
    const prefix = type === 'fruit' ? 'CUS-FRT' : 'CUS-VEG';
    const productId = `${prefix}-${String(customCount + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`;

    const product = await Product.create({
      productId,
      type,
      englishName: (englishName || bengaliName).trim(),
      bengaliName: (bengaliName || englishName).trim(),
      transliteration: (transliteration || englishName || '').trim(),
      hindiName: (hindiName || '').trim(),
      category: category || (type === 'fruit' ? 'Common Fruits' : 'Common Vegetables'),
      availability,
      season,
      varieties: Array.isArray(varieties) ? varieties : String(varieties).split(',').map(s => s.trim()).filter(Boolean),
      regionalNames: Array.isArray(regionalNames) ? regionalNames : String(regionalNames).split(',').map(s => s.trim()).filter(Boolean),
      unit,
      price: Number(price) || 0,
      costPrice: Number(costPrice) || 0,
      stockQty: Number(stockQty) || 0,
      minStockQty: Number(minStockQty) || 5,
      maxStockQty: Number(maxStockQty) || 100,
      inShop: !!inShop,
      isCustom: true
    });

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    res.status(201).json({ product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/products/:id — Update product details, prices, min/max thresholds, inShop flag
router.patch('/:id', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    const fields = ['englishName', 'bengaliName', 'transliteration', 'hindiName', 'category', 'availability', 'season', 'unit', 'inShop'];
    fields.forEach(f => {
      if (req.body[f] !== undefined) product[f] = req.body[f];
    });

    if (req.body.price !== undefined) product.price = Math.max(0, Number(req.body.price) || 0);
    if (req.body.costPrice !== undefined) product.costPrice = Math.max(0, Number(req.body.costPrice) || 0);
    if (req.body.minStockQty !== undefined) product.minStockQty = Math.max(0, Number(req.body.minStockQty) || 0);
    if (req.body.maxStockQty !== undefined) product.maxStockQty = Math.max(0, Number(req.body.maxStockQty) || 0);
    if (Array.isArray(req.body.varieties)) product.varieties = req.body.varieties;
    if (Array.isArray(req.body.regionalNames)) product.regionalNames = req.body.regionalNames;

    await product.save();
    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/:id/stock — Add/Deduct stock quantity cleanly & record StockHistory
router.post('/:id/stock', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const { deltaQty, setQty, reason = 'manual_adjustment', note = '' } = req.body || {};
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    const previousQty = product.stockQty;
    let newQty = previousQty;
    if (setQty !== undefined && setQty !== null) {
      newQty = Math.max(0, Number(setQty) || 0);
    } else {
      newQty = Math.max(0, previousQty + (Number(deltaQty) || 0));
    }
    const changeQty = Math.round((newQty - previousQty) * 100) / 100;

    product.stockQty = newQty;
    if (newQty > 0 && !product.inShop) product.inShop = true;
    await product.save();

    await StockHistory.create({
      product: product._id,
      productId: product.productId,
      productName: `${product.englishName} – ${product.bengaliName}`,
      changeQty,
      previousQty,
      newQty,
      reason,
      actorUid: req.user.firebaseUid,
      note
    });

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    if (product.stockStatus === 'Out of Stock' || product.stockStatus === 'Low Stock') {
      await notifyShopkeepers(io, {
        type: product.stockStatus === 'Out of Stock' ? 'out_of_stock' : 'low_stock',
        title: `${product.stockStatus}: ${product.englishName}`,
        message: `${product.englishName} – ${product.bengaliName} is now ${product.stockStatus} (${newQty} ${product.unit}).`,
        meta: { productId: product.productId }
      });
    }

    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products/:id/image — Upload/Replace Cloudinary Product Image (Shopkeeper only)
router.post('/:id/image', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64) return res.status(400).json({ error: 'imageBase64 data URI is required.' });

    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    if (product.imagePublicId) {
      await deleteProductImage(product.imagePublicId).catch(() => {});
    }

    const uploaded = await uploadProductImage(imageBase64, `${product.productId}_${Date.now()}`);
    product.imageUrl = uploaded.url;
    product.imagePublicId = uploaded.publicId;
    const existingExtra = (product.images || []).slice(1);
    product.images = [{ url: uploaded.url, publicId: uploaded.publicId }, ...existingExtra];
    await product.save();

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/:id/image — Delete Cloudinary Product Image (Shopkeeper only)
router.delete('/:id/image', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    if (product.imagePublicId) {
      await deleteProductImage(product.imagePublicId).catch(() => {});
    }
    product.imageUrl = '';
    product.imagePublicId = '';
    product.images = (product.images || []).slice(1);
    await product.save();

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
