const mongoose = require('mongoose');

async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.warn('[MongoDB] MONGODB_URI is not set in backend/.env — skipping DB connection until configured.');
    return false;
  }

  if (/<(?:db_)?password>/i.test(uri)) {
    console.error('[MongoDB] MONGODB_URI still contains the <db_password> placeholder. Replace it with your actual Atlas DB user password (without angle brackets < >).');
    return false;
  }

  const hasExplicitDb = /^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(uri);
  const connectOptions = {
    serverSelectionTimeoutMS: 10000,
    ...(hasExplicitDb ? {} : { dbName: process.env.MONGODB_DB_NAME || 'sabzibazar' })
  };

  try {
    await mongoose.connect(uri, connectOptions);
    console.log(`[MongoDB] Connected cleanly to MongoDB Atlas (db: ${mongoose.connection.name})`);
    return true;
  } catch (err) {
    console.error('[MongoDB] Connection failed:', err.message);
    return false;
  }
}

module.exports = { connectDatabase };
