const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Product = require('../models/Product');
const Bill = require('../models/Bill');
const User = require('../models/User');
const StockHistory = require('../models/StockHistory');
const { requireAuth, requireShopkeeper } = require('../middleware/auth');
const { notifyShopkeepers, notifyCustomer } = require('../services/notificationHelper');
const { sendEmail } = require('../config/mailer');

// GET /api/orders — Customers see their own; Shopkeepers see all
router.get('/', requireAuth, async (req, res) => {
  try {
    const query = req.user.role === 'shopkeeper'
      ? {}
      : { customerUid: req.user.firebaseUid };
    const orders = await Order.find(query).sort({ createdAt: -1 }).limit(150).lean();
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders/bills — Customer gets own bills; Shopkeeper gets all bills
router.get('/bills', requireAuth, async (req, res) => {
  try {
    const query = req.user.role === 'shopkeeper'
      ? {}
      : { customerUid: req.user.firebaseUid, billType: 'customer_sale' };
    const bills = await Bill.find(query).sort({ createdAt: -1 }).limit(150).lean();
    res.json({ bills });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/orders — Place online customer order OR POS counter sale
router.post('/', requireAuth, async (req, res) => {
  try {
    const {
      source = 'online',
      customerName,
      customerPhone = '',
      customerEmail = '',
      deliveryType = 'delivery',
      deliveryAddress = '',
      deliveryCoords = null,
      deliveryDistanceKm = 0,
      deliverySlot = 'Express (45 mins)',
      notes = '',
      items = [],
      discount = 0,
      deliveryCharges = 0,
      paymentMethod = 'Cash on Delivery'
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must contain at least one item.' });
    }

    if (source === 'pos_counter' && req.user.role !== 'shopkeeper') {
      return res.status(403).json({ error: 'Only shopkeepers can create POS counter bills.' });
    }

    // 1. Validate stock availability BEFORE deducting
    const resolvedItems = [];
    let subtotal = 0;

    for (const rawItem of items) {
      const qty = Number(rawItem.qty) || 0;
      if (qty <= 0) return res.status(400).json({ error: 'Invalid item quantity.' });

      let productDoc = null;
      if (rawItem.product) {
        productDoc = await Product.findById(rawItem.product);
      } else if (rawItem.productId) {
        productDoc = await Product.findOne({ productId: rawItem.productId });
      }

      if (source === 'online') {
        if (!productDoc || !productDoc.inShop || !(Number(productDoc.price) > 0)) {
          return res.status(400).json({
            error: `${productDoc ? `${productDoc.englishName} – ${productDoc.bengaliName}` : 'Requested item'} does not have an active price set by the shopkeeper yet.`
          });
        }
      }

      if (productDoc) {
        // Prevent orders from exceeding available stock (protects both online & counter POS stock accuracy)
        if (productDoc.stockQty < qty) {
          return res.status(400).json({
            error: `Insufficient stock for ${productDoc.englishName} – ${productDoc.bengaliName}. Available: ${productDoc.stockQty} ${productDoc.unit}`
          });
        }
      }

      const unitPrice = rawItem.unitPrice !== undefined
        ? Number(rawItem.unitPrice)
        : (productDoc ? productDoc.price : 0);
      const lineTotal = Math.round(qty * unitPrice * 100) / 100;
      subtotal += lineTotal;

      resolvedItems.push({
        productDoc,
        orderItem: {
          product: productDoc ? productDoc._id : null,
          productId: productDoc ? productDoc.productId : (rawItem.productId || ''),
          name: productDoc ? `${productDoc.englishName} – ${productDoc.bengaliName}` : rawItem.name,
          qty,
          unit: rawItem.unit || (productDoc ? productDoc.unit : 'kg'),
          unitPrice,
          total: lineTotal
        }
      });
    }

    const cleanDiscount = Math.max(0, Number(discount) || 0);
    const cleanDelivery = Math.max(0, Number(deliveryCharges) || 0);
    const finalAmount = Math.max(0, Math.round((subtotal - cleanDiscount + cleanDelivery) * 100) / 100);

    const totalOrderCount = await Order.countDocuments();
    const seq = 1001 + totalOrderCount;
    const orderNumber = `ORD-${seq}`;
    const invoiceNumber = `INV-${seq}`;

    const initialStatus = source === 'pos_counter' ? 'Delivered' : 'Confirmed';
    const initialPayStatus = (source === 'pos_counter' || paymentMethod === 'Cash at Store') ? 'Paid' : 'Pending';

    // 2. Deduct stock & log StockHistory
    const io = req.app.get('io');
    for (const entry of resolvedItems) {
      const p = entry.productDoc;
      if (!p) continue;
      const prevQty = p.stockQty;
      const newQty = Math.max(0, Math.round((prevQty - entry.orderItem.qty) * 100) / 100);
      p.stockQty = newQty;
      p.totalSoldQty = Math.round(((p.totalSoldQty || 0) + entry.orderItem.qty) * 100) / 100;
      await p.save();

      await StockHistory.create({
        product: p._id,
        productId: p.productId,
        productName: `${p.englishName} – ${p.bengaliName}`,
        changeQty: -entry.orderItem.qty,
        previousQty: prevQty,
        newQty,
        reason: 'sale_confirmed',
        referenceId: orderNumber,
        actorUid: req.user.firebaseUid,
        note: `${source === 'pos_counter' ? 'POS Bill' : 'Home Order'} ${orderNumber}`
      });

      if (io) io.emit('stock:updated', { product: p });

      if (p.stockStatus === 'Low Stock' || p.stockStatus === 'Out of Stock') {
        await notifyShopkeepers(io, {
          type: p.stockStatus === 'Out of Stock' ? 'out_of_stock' : 'low_stock',
          title: `${p.stockStatus}: ${p.englishName}`,
          message: `${p.englishName} dropped to ${newQty} ${p.unit} after ${orderNumber}.`,
          meta: { productId: p.productId }
        });
      }
    }

    // 3. Create Order & Bill records
    const order = await Order.create({
      orderNumber,
      invoiceNumber,
      source,
      customerUid: source === 'pos_counter' ? 'walkin' : req.user.firebaseUid,
      customerName: customerName || req.user.name,
      customerEmail: customerEmail || req.user.email || '',
      customerPhone: customerPhone || req.user.phone || '',
      deliveryType: source === 'pos_counter' ? 'counter' : deliveryType,
      deliveryAddress: deliveryAddress || '',
      deliveryCoords: deliveryCoords || { lat: null, lng: null },
      deliveryDistanceKm: Number(deliveryDistanceKm) || 0,
      deliverySlot,
      notes,
      items: resolvedItems.map(r => r.orderItem),
      subtotal: Math.round(subtotal * 100) / 100,
      discount: cleanDiscount,
      deliveryCharges: cleanDelivery,
      finalAmount,
      paymentMethod,
      paymentStatus: initialPayStatus,
      status: initialStatus,
      stockDeducted: true
    });

    const shopkeeper = await User.findOne({ role: 'shopkeeper' }).lean();
    const shopDetails = {
      name: shopkeeper?.shopName || 'Maa Durga Sabzi & Fruit Bazar',
      address: shopkeeper?.shopAddress || 'Stall #12, Sabzi Mandi Market Road',
      phone: shopkeeper?.shopPhone || '+91 98765 43210'
    };

    const bill = await Bill.create({
      invoiceNumber,
      billType: 'customer_sale',
      orderNumber,
      order: order._id,
      customerUid: order.customerUid,
      shopDetails,
      partyDetails: {
        name: order.customerName,
        phone: order.customerPhone,
        email: order.customerEmail,
        address: order.deliveryAddress
      },
      items: order.items,
      subtotal: order.subtotal,
      discount: order.discount,
      deliveryCharges: order.deliveryCharges,
      finalAmount: order.finalAmount,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus
    });

    // 4. Real-time Socket.IO & Push Notifications & Email
    if (io) {
      io.emit('order:created', { order, bill });
    }

    if (source === 'online') {
      await notifyShopkeepers(io, {
        type: 'new_order',
        title: `🛒 New Home Order ${orderNumber}`,
        message: `${order.customerName} ordered ${order.items.length} items (₹${order.finalAmount.toFixed(2)}) — ${order.deliverySlot}`,
        meta: { orderNumber }
      });

      await notifyCustomer(io, req.user.firebaseUid, {
        type: 'order_confirmed',
        title: `✅ Order ${orderNumber} Confirmed`,
        message: `Your fresh produce order (₹${order.finalAmount.toFixed(2)}) is confirmed!`,
        meta: { orderNumber }
      });

      if (order.customerEmail) {
        await sendEmail({
          to: order.customerEmail,
          subject: `Order Confirmed: ${orderNumber} (${invoiceNumber}) — ${shopDetails.name}`,
          html: `
            <h2>Thank you, ${order.customerName}!</h2>
            <p>Your order <strong>${orderNumber}</strong> (Invoice: <strong>${invoiceNumber}</strong>) has been confirmed.</p>
            <ul>
              ${order.items.map(i => `<li>${i.name}: ${i.qty} ${i.unit} &times; ₹${i.unitPrice} = ₹${i.total.toFixed(2)}</li>`).join('')}
            </ul>
            <p><strong>Subtotal:</strong> ₹${order.subtotal.toFixed(2)}<br/>
               <strong>Discount:</strong> -₹${order.discount.toFixed(2)}<br/>
               <strong>Delivery:</strong> ₹${order.deliveryCharges.toFixed(2)}<br/>
               <strong>Final Amount:</strong> ₹${order.finalAmount.toFixed(2)} (${order.paymentMethod})</p>
            <p>Regards,<br/>${shopDetails.name}</p>
          `
        });
      }
    }

    res.status(201).json({ order, bill });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/orders/:id/status — Update order status (Shopkeeper only)
router.patch('/:id/status', requireAuth, requireShopkeeper, async (req, res) => {
  try {
    const { status, paymentStatus, reason } = req.body || {};
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found.' });

    const prevStatus = order.status;
    if (status) order.status = status;
    if (paymentStatus) order.paymentStatus = paymentStatus;
    if (reason && String(reason).trim()) {
      const cleanReason = String(reason).trim();
      order.notes = order.notes ? `${order.notes} | ${cleanReason}` : cleanReason;
    }
    if (status === 'Delivered' && !paymentStatus) {
      order.paymentStatus = 'Paid';
    }

    const io = req.app.get('io');

    // Restore stock if order transitions into Cancelled
    if (status === 'Cancelled' && prevStatus !== 'Cancelled' && order.stockDeducted) {
      for (const item of order.items) {
        if (!item.product) continue;
        const p = await Product.findById(item.product);
        if (!p) continue;
        const prevQty = p.stockQty;
        const newQty = Math.round((prevQty + item.qty) * 100) / 100;
        p.stockQty = newQty;
        p.totalSoldQty = Math.max(0, Math.round(((p.totalSoldQty || 0) - item.qty) * 100) / 100);
        await p.save();

        await StockHistory.create({
          product: p._id,
          productId: p.productId,
          productName: `${p.englishName} – ${p.bengaliName}`,
          changeQty: item.qty,
          previousQty: prevQty,
          newQty,
          reason: 'order_cancelled_restore',
          referenceId: order.orderNumber,
          actorUid: req.user.firebaseUid,
          note: `Stock restored on cancellation of ${order.orderNumber}`
        });
        if (io) io.emit('stock:updated', { product: p });
      }
      order.stockDeducted = false;
    }

    await order.save();

    if (order.paymentStatus) {
      await Bill.findOneAndUpdate({ order: order._id }, { paymentStatus: order.paymentStatus });
    }

    if (io) io.emit('order:statusUpdated', { order });

    const notifMap = {
      'Confirmed': { type: 'order_confirmed', title: `✅ Order ${order.orderNumber} Confirmed` },
      'Packing': { type: 'order_packing', title: `📦 Order ${order.orderNumber} Being Packed` },
      'Out for Delivery': { type: 'order_out_for_delivery', title: `🚚 Order ${order.orderNumber} Out for Delivery` },
      'Delivered': { type: 'order_delivered', title: `🎉 Order ${order.orderNumber} Delivered` },
      'Cancelled': { type: 'order_cancelled', title: `❌ Order ${order.orderNumber} Cancelled` }
    };
    const meta = notifMap[order.status];
    if (meta && order.customerUid !== 'walkin') {
      await notifyCustomer(io, order.customerUid, {
        type: meta.type,
        title: meta.title,
        message: `Your order ${order.orderNumber} status is now: ${order.status}.`,
        meta: { orderNumber: order.orderNumber, status: order.status }
      });

      if (order.customerEmail && (order.status === 'Delivered' || order.status === 'Cancelled')) {
        await sendEmail({
          to: order.customerEmail,
          subject: `${meta.title}`,
          html: `<p>Hello ${order.customerName},</p><p>Your order <strong>${order.orderNumber}</strong> is now <strong>${order.status}</strong> (Total: ₹${order.finalAmount.toFixed(2)}).</p>`
        });
      }
    }

    res.json({ order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
