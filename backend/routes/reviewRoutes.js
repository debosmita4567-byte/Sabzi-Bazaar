const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const AppReview = require('../models/AppReview');
const ProductReview = require('../models/ProductReview');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { verifyIdToken } = require('../config/firebaseAdmin');

async function getOptionalUid(req) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return null;
    const decoded = await verifyIdToken(token);
    return decoded?.uid || null;
  } catch {
    return null;
  }
}

async function resolveProduct(paramId) {
  if (mongoose.Types.ObjectId.isValid(paramId)) {
    const byObj = await Product.findById(paramId);
    if (byObj) return byObj;
  }
  return Product.findOne({ productId: paramId });
}

async function getAppReviewStats() {
  const agg = await AppReview.aggregate([
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
  ]);
  const avg = agg[0]?.avg ? Math.round(agg[0].avg * 10) / 10 : 0;
  const count = agg[0]?.count || 0;
  return { avg, count };
}

// GET /api/reviews/app — Public summary + recent feedback (+ caller's review if authenticated)
router.get('/app', async (req, res) => {
  try {
    const uid = await getOptionalUid(req);
    const [{ avg, count }, reviews, myReview] = await Promise.all([
      getAppReviewStats(),
      AppReview.find().sort({ updatedAt: -1 }).limit(30).lean(),
      uid ? AppReview.findOne({ customerUid: uid }).lean() : Promise.resolve(null),
    ]);
    res.json({ avg, count, reviews, myReview });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reviews/app — Submit or update logged-in user's overall application review
router.post('/app', requireAuth, async (req, res) => {
  try {
    const rating = Math.round(Number(req.body?.rating));
    const comment = String(req.body?.comment || '').trim().slice(0, 600);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }

    const customerName = req.user.name || (req.user.email ? req.user.email.split('@')[0] : 'Customer');
    const review = await AppReview.findOneAndUpdate(
      { customerUid: req.user.firebaseUid },
      { customerName, rating, comment },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const { avg, count } = await getAppReviewStats();
    const io = req.app.get('io');
    if (io) io.emit('reviews:appUpdated', { avg, count });

    res.json({ review, avg, count });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/reviews/products/:productId — Reviews for a product + caller's eligible unreviewed delivered orders
router.get('/products/:productId', async (req, res) => {
  try {
    const prod = await resolveProduct(req.params.productId);
    if (!prod) return res.status(404).json({ error: 'Product not found.' });

    const uid = await getOptionalUid(req);
    const reviews = await ProductReview.find({ productId: prod.productId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    let eligibleOrders = [];
    let deliveredCount = 0;
    let alreadyReviewedCount = 0;

    if (uid) {
      const deliveredOrders = await Order.find({
        customerUid: uid,
        status: 'Delivered',
        $or: [
          { 'items.product': prod._id },
          { 'items.productId': prod.productId },
        ],
      }).sort({ createdAt: -1 }).lean();

      deliveredCount = deliveredOrders.length;
      const existing = await ProductReview.find({
        customerUid: uid,
        productId: prod.productId,
      }).select('orderId').lean();
      const reviewedSet = new Set(existing.map(r => String(r.orderId)));
      alreadyReviewedCount = deliveredOrders.filter(o => reviewedSet.has(String(o._id))).length;
      eligibleOrders = deliveredOrders
        .filter(o => !reviewedSet.has(String(o._id)))
        .map(o => ({ _id: o._id, orderNumber: o.orderNumber, createdAt: o.createdAt }));
    }

    res.json({
      productId: prod.productId,
      ratingAvg: prod.ratingAvg || 0,
      ratingCount: prod.ratingCount || 0,
      reviews,
      eligibleOrders,
      deliveredCount,
      alreadyReviewedCount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reviews/products/:productId — Rate a product ONLY for a Delivered order containing it (1 review per order)
router.post('/products/:productId', requireAuth, async (req, res) => {
  try {
    const prod = await resolveProduct(req.params.productId);
    if (!prod) return res.status(404).json({ error: 'Product not found.' });

    const rating = Math.round(Number(req.body?.rating));
    const comment = String(req.body?.comment || '').trim().slice(0, 600);
    const requestedOrderId = req.body?.orderId ? String(req.body.orderId).trim() : '';

    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }

    // Find caller's Delivered orders that actually include this product
    const deliveredOrders = await Order.find({
      customerUid: req.user.firebaseUid,
      status: 'Delivered',
      $or: [
        { 'items.product': prod._id },
        { 'items.productId': prod.productId },
      ],
    }).sort({ createdAt: -1 });

    if (deliveredOrders.length === 0) {
      return res.status(403).json({
        error: 'You can only rate and review products after your order has been delivered.'
      });
    }

    let targetOrder = null;
    if (requestedOrderId) {
      targetOrder = deliveredOrders.find(o => String(o._id) === requestedOrderId);
      if (!targetOrder) {
        return res.status(403).json({
          error: 'Selected order is not a delivered order containing this product.'
        });
      }
    } else {
      const existing = await ProductReview.find({
        customerUid: req.user.firebaseUid,
        productId: prod.productId,
      }).select('orderId').lean();
      const reviewedSet = new Set(existing.map(r => String(r.orderId)));
      targetOrder = deliveredOrders.find(o => !reviewedSet.has(String(o._id)));
      if (!targetOrder) {
        return res.status(409).json({
          error: 'You have already submitted a review for each delivered purchase of this product.'
        });
      }
    }

    const dup = await ProductReview.findOne({
      customerUid: req.user.firebaseUid,
      orderId: targetOrder._id,
      productId: prod.productId,
    });
    if (dup) {
      return res.status(409).json({
        error: 'You have already rated this product for this order.'
      });
    }

    const userDoc = req.user || await User.findOne({ firebaseUid: req.user.firebaseUid });
    const customerName = userDoc?.name || (userDoc?.email ? userDoc.email.split('@')[0] : 'Verified Buyer');

    const review = await ProductReview.create({
      product: prod._id,
      productId: prod.productId,
      orderId: targetOrder._id,
      orderNumber: targetOrder.orderNumber || '',
      customerUid: req.user.firebaseUid,
      customerName,
      rating,
      comment,
    });

    const agg = await ProductReview.aggregate([
      { $match: { productId: prod.productId } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }
    ]);
    prod.ratingAvg = agg[0]?.avg ? Math.round(agg[0].avg * 10) / 10 : rating;
    prod.ratingCount = agg[0]?.count || 1;
    await prod.save();

    const io = req.app.get('io');
    if (io) io.emit('stock:updated', { product: prod.toObject() });

    res.status(201).json({
      review,
      ratingAvg: prod.ratingAvg,
      ratingCount: prod.ratingCount,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate review for this delivered purchase is not allowed.' });
    }
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
