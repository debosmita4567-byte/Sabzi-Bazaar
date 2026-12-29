const express = require('express');
const router = express.Router();
const Wastage = require('../models/Wastage');
const Product = require('../models/Product');
const StockHistory = require('../models/StockHistory');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const { notifyShopkeepers } = require('../services/notificationHelper');

router.use(requireAuth, requireShopkeeper);

router.get('/', async (req, res) => {
  try {
    const records = await Wastage.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ records });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { productId, qty, reason = 'Spoiled / Damaged' } = req.body || {};
    const wasteQty = Number(qty) || 0;
    if (!productId || wasteQty <= 0) {
      return res.status(400).json({ error: 'Product and positive wastage quantity are required.' });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found.' });

    const prevQty = product.stockQty;
    const deductedQty = Math.min(prevQty, wasteQty);
    const newQty = Math.max(0, Math.round((prevQty - wasteQty) * 100) / 100);

    product.stockQty = newQty;
    product.totalWastedQty = Math.round(((product.totalWastedQty || 0) + wasteQty) * 100) / 100;
    await product.save();

    const rateForLoss = product.costPrice > 0 ? product.costPrice : product.price;
    const estimatedLoss = Math.round(wasteQty * rateForLoss * 100) / 100;

    const wastage = await Wastage.create({
      product: product._id,
      productId: product.productId,
      productName: `${product.englishName} – ${product.bengaliName}`,
      qty: wasteQty,
      unit: product.unit,
      estimatedLoss,
      reason,
      recordedByUid: req.user.firebaseUid
    });

    await StockHistory.create({
      product: product._id,
      productId: product.productId,
      productName: `${product.englishName} – ${product.bengaliName}`,
      changeQty: -deductedQty,
      previousQty: prevQty,
      newQty,
      reason: 'wastage',
      referenceId: String(wastage._id),
      actorUid: req.user.firebaseUid,
      note: reason
    });

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product });

    if (product.stockStatus === 'Low Stock' || product.stockStatus === 'Out of Stock') {
      await notifyShopkeepers(io, {
        type: product.stockStatus === 'Out of Stock' ? 'out_of_stock' : 'low_stock',
        title: `${product.stockStatus} after wastage: ${product.englishName}`,
        message: `${wasteQty} ${product.unit} wasted (${reason}). Remaining stock: ${newQty} ${product.unit}.`,
        meta: { productId: product.productId }
      });
    }

    res.status(201).json({ wastage, product });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
