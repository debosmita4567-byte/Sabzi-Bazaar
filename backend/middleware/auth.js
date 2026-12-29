const { verifyIdToken } = require('../config/firebaseAdmin');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }

    const decoded = await verifyIdToken(token);
    req.firebaseUser = decoded;

    // Load or auto-create MongoDB user profile
    let user = await User.findOne({ firebaseUid: decoded.uid });
    if (!user) {
      const initialAdminEmail = (process.env.INITIAL_SHOPKEEPER_EMAIL || '').trim().toLowerCase();
      const emailLow = (decoded.email || '').toLowerCase();
      const role = (initialAdminEmail && emailLow === initialAdminEmail) ? 'shopkeeper' : 'customer';

      user = await User.create({
        firebaseUid: decoded.uid,
        email: emailLow,
        emailVerified: !!decoded.email_verified,
        name: decoded.name || (emailLow ? emailLow.split('@')[0] : 'User'),
        role
      });
    } else if (decoded.email_verified && !user.emailVerified) {
      user.emailVerified = true;
      await user.save();
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.', details: err.message });
  }
}

function requireShopkeeper(req, res, next) {
  if (!req.user || req.user.role !== 'shopkeeper') {
    return res.status(403).json({ error: 'Access denied. Shopkeeper/Admin privileges required.' });
  }
  next();
}

module.exports = { requireAuth, requireShopkeeper };
