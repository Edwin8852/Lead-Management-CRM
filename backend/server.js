const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
const http = require('http');
const app = require('./src/app');
const { connectDB, disconnectDB } = require('./src/config/db');
const { startScheduler, stopScheduler } = require('./src/services/reportSchedulerService');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Start server after connecting to database
const startServer = async () => {
  try {
    await connectDB();
    startScheduler();

    server.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`🚀 Lead Management CRM Backend Running`);
      console.log(`📡 Port: ${PORT}`);
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🩺 Health Check: http://localhost:${PORT}/api/health`);
      console.log(`===============================================`);
    });
  } catch (err) {
    console.error('Fatal Server Startup Error:', err.message);
    process.exit(1);
  }
};

startServer();

// Graceful Shutdown handling
const handleGracefulShutdown = async (signal) => {
  console.log(`\n🛑 Received ${signal}. Commencing graceful shutdown...`);
  stopScheduler();
  server.close(async () => {
    console.log('🛑 HTTP server closed.');
    try {
      await disconnectDB();
      console.log('✅ Graceful shutdown completed.');
      process.exit(0);
    } catch (err) {
      console.error('Error during database disconnect:', err);
      process.exit(1);
    }
  });

  // Force close after 10 seconds if shutdown hangs
  setTimeout(() => {
    console.error('⚠️ Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000);
};

process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Promise Rejection:', err);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});
