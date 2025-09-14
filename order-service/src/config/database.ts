import sqlite3 from 'sqlite3';
import { logger } from '../utils/logger';
import * as fs from 'fs';
import * as path from 'path';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'orders.db');


export async function initDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const dbDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }

    const db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        logger.error('Failed to connect to database:', err);
        reject(err);
        return;
      }

      logger.info('Connected to SQLite database', { path: DB_PATH });

      // Create tables
      const createTableSQL = `
        CREATE TABLE IF NOT EXISTS processed_orders (
          order_id TEXT PRIMARY KEY,
          processed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `;

      db.run(createTableSQL, (err) => {
        if (err) {
          logger.error('Failed to create processed_orders table:', err);
          reject(err);
          return;
        }

        logger.info('Database tables initialized');
        db.close();
        resolve();
      });
    });
  });
}

export { DB_PATH };