const mongoose = require('mongoose');

/**
 * Connect to MongoDB database
 * Implements robust connection options, lifecycle event logging, and graceful error handling.
 */
const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/lead_management_crm';

  try {
    const conn = await mongoose.connect(uri, {
      autoIndex: true, // Build indexes automatically in development
      serverSelectionTimeoutMS: 5000, // Timeout after 5s if unable to reach server
    });

    console.log(`🍃 MongoDB Connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

// Mongoose Connection Event Listeners
mongoose.connection.on('connected', () => {
  console.log('📦 Mongoose default connection open to DB');
});

mongoose.connection.on('error', (err) => {
  console.error(`❌ Mongoose connection error: ${err.message}`);
});

mongoose.connection.on('disconnected', () => {
  console.warn('⚠️ Mongoose default connection disconnected');
});

// Graceful close helper
const disconnectDB = async () => {
  await mongoose.connection.close();
  console.log('🔒 Mongoose connection closed due to app termination');
};

module.exports = {
  connectDB,
  disconnectDB
};
