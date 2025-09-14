import app from './app';
import { logger } from './utils/logger';
import { initDatabase } from './config/database';
import { redisClient } from './config/redis';

const PORT = process.env.PORT || 8080;

async function startServer() {
  try {
    // Initialize database
    await initDatabase();
    logger.info('Database initialized');

    // Connect to Redis
    await redisClient.connect();
    logger.info('Connected to Redis');

    // Start server
    app.listen(PORT, () => {
      logger.info(`Order Service running on port ${PORT}`);
      logger.info(`Health check: http://localhost:${PORT}/health`);
      logger.info(`Orders endpoint: http://localhost:${PORT}/orders`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Received SIGTERM, shutting down gracefully');
  await redisClient.quit();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('Received SIGINT, shutting down gracefully');
  await redisClient.quit();
  process.exit(0);
});

startServer();