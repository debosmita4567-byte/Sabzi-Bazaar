const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Server } = require('socket.io');

dotenv.config({ path: path.join(__dirname, '.env') });

const { connectDatabase } = require('./config/db');
const { initFirebaseAdmin, verifyIdToken } = require('./config/firebaseAdmin');
const { initCloudinary } = require('./config/cloudinary');
const { initMailer } = require('./config/mailer');
const { initGemini } = require('./config/gemini');
const { startCronJobs } = require('./jobs/stockCron');
const { seedProductsIfNeeded } = require('./data/seedCatalog');
const User = require('./models/User');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const wastageRoutes = require('./routes/wastageRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const voiceRoutes = require('./routes/voiceRoutes');
const reviewRoutes = require('./routes/reviewRoutes');

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://localhost:8080')
  .split(',')
  .map(s => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '12mb' }));

// Socket.IO Real-Time Server
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE']
  }
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    const decoded = await verifyIdToken(token);
    const user = await User.findOne({ firebaseUid: decoded.uid }).lean();
    socket.user = user || { firebaseUid: decoded.uid, role: 'customer' };
    next();
  } catch (err) {
    next();
  }
});

io.on('connection', (socket) => {
  if (socket.user) {
    socket.join(`user:${socket.user.firebaseUid}`);
    if (socket.user.role === 'shopkeeper') {
      socket.join('role:shopkeeper');
    }
  }
});

app.set('io', io);

// Health & Integration Readiness Endpoint
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'SabziBazar AI Backend',
    integrations: {
      mongodb: require('mongoose').connection.readyState === 1,
      firebaseAdmin: require('./config/firebaseAdmin').getIsReady(),
      cloudinary: require('./config/cloudinary').isConfigured(),
      nodemailer: !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS),
      gemini: require('./config/gemini').isConfigured(),
      razorpayEnabled: process.env.RAZORPAY_ENABLED === 'true'
    }
  });
});

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/wastage', wastageRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/reviews', reviewRoutes);

const PORT = Number(process.env.PORT || 5000);

async function bootstrap() {
  initFirebaseAdmin();
  initCloudinary();
  initMailer();
  initGemini();

  const dbConnected = await connectDatabase();
  if (dbConnected) {
    await seedProductsIfNeeded(false);
    startCronJobs(io);
  }

  server.listen(PORT, () => {
    console.log(`[Server] SabziBazar AI Express + Socket.IO running on http://localhost:${PORT}`);
  });
}

bootstrap();
