const express = require('express');
const router = express.Router();
const Supplier = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Bill = require('../models/Bill');
const User = require('../models/User');
const StockHistory = require('../models/StockHistory');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');

router.use(requireAuth, requireShopkeeper);

// Suppliers CRUD
router.get('/', async (req, res) => {
  try {
    const suppliers = await Supplier.find().sort({ name: 1 }).lean();
    res.json({ suppliers });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, contactPerson, phone, email, address, produceSupplied, notes } = req.body || {};
    if (!name || !phone) return res.status(400).json({ error: 'Supplier name and phone are required.' });
    const supplier = await Supplier.create({
      name: String(name).trim(),
      contactPerson: String(contactPerson || '').trim(),
      phone: String(phone).trim(),
      email: String(email || '').trim(),
      address: String(address || '').trim(),
      produceSupplied: Array.isArray(produceSupplied) ? produceSupplied : String(produceSupplied || '').split(',').map(s => s.trim()).filter(Boolean),
      notes: String(notes || '').trim()
    });
    res.status(201).json({ supplier });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await Supplier.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Purchase Records
router.get('/purchases', async (req, res) => {
  try {
    const purchases = await Purchase.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json({ purchases });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/purchases', async (req, res) => {
  try {
    const { supplierId, items = [], paymentStatus = 'Paid', notes = '' } = req.body || {};
    if (!supplierId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Supplier and at least one purchased item are required.' });
    }

    const supplier = await Supplier.findById(supplierId);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });

    const io = req.app.get('io');
    const resolvedItems = [];
    let totalAmount = 0;

    for (const raw of items) {
      const product = await Product.findById(raw.product);
      if (!product) return res.status(404).json({ error: `Product not found: ${raw.product}` });
      const qty = Math.max(0.1, Number(raw.qty) || 0);
      const costPerUnit = Math.max(0, Number(raw.costPerUnit) || 0);
      const totalCost = Math.round(qty * costPerUnit * 100) / 100;
      totalAmount += totalCost;

      const prevQty = product.stockQty;
      const newQty = Math.round((prevQty + qty) * 100) / 100;
      product.stockQty = newQty;
      if (costPerUnit > 0) product.costPrice = costPerUnit;
      product.inShop = true;
      await product.save();

      resolvedItems.push({
        product: product._id,
        productId: product.productId,
        name: `${product.englishName} – ${product.bengaliName}`,
        qty,
        unit: product.unit,
        costPerUnit,
        totalCost
      });

      await StockHistory.create({
        product: product._id,
        productId: product.productId,
        productName: `${product.englishName} – ${product.bengaliName}`,
        changeQty: qty,
        previousQty: prevQty,
        newQty,
        reason: 'purchase_received',
        actorUid: req.user.firebaseUid,
        note: `Purchased from ${supplier.name}`
      });

      if (io) io.emit('stock:updated', { product });
    }

    const count = await Purchase.countDocuments();
    const purchaseBillNumber = `PUR-${1001 + count}`;

    const purchase = await Purchase.create({
      purchaseBillNumber,
      supplier: supplier._id,
      supplierName: supplier.name,
      supplierPhone: supplier.phone,
      items: resolvedItems,
      totalAmount: Math.round(totalAmount * 100) / 100,
      paymentStatus,
      notes,
      recordedByUid: req.user.firebaseUid
    });

    const shopkeeper = await User.findOne({ role: 'shopkeeper' }).lean();
    const bill = await Bill.create({
      invoiceNumber: purchaseBillNumber,
      billType: 'supplier_purchase',
      purchase: purchase._id,
      shopDetails: {
        name: shopkeeper?.shopName || 'Maa Durga Sabzi & Fruit Bazar',
        address: shopkeeper?.shopAddress || 'Stall #12, Sabzi Mandi Market Road',
        phone: shopkeeper?.shopPhone || '+91 98765 43210'
      },
      partyDetails: {
        name: supplier.name,
        phone: supplier.phone,
        email: supplier.email || '',
        address: supplier.address || ''
      },
      items: resolvedItems.map(i => ({
        name: i.name,
        qty: i.qty,
        unit: i.unit,
        unitPrice: i.costPerUnit,
        total: i.totalCost
      })),
      subtotal: purchase.totalAmount,
      finalAmount: purchase.totalAmount,
      paymentMethod: 'Cash at Store',
      paymentStatus
    });

    res.status(201).json({ purchase, bill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
