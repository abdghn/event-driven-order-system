import Database from 'better-sqlite3';
import { logger } from '../utils/logger';
import * as path from 'path';
import * as fs from 'fs';

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'orders.db');

export class IdempotencyService {
  private db: Database.Database;

  constructor(dbPath?: string) {
    const finalDbPath = dbPath || DB_PATH;
    
    // Untuk in-memory database (testing), skip directory creation
    if (finalDbPath !== ':memory:') {
      const dbDir = path.dirname(finalDbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
        logger.debug('Created database directory:', dbDir);
      }
    }
    
    this.db = new Database(finalDbPath);
    this.initTable();
    logger.debug('IdempotencyService initialized with database:', finalDbPath);
  }

  private initTable(): void {
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS processed_orders (
        order_id TEXT PRIMARY KEY,
        processed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    try {
      this.db.exec(createTableSQL);
      logger.debug('Processed orders table ready');
    } catch (err) {
      logger.error('Failed to create processed_orders table:', err);
      throw err;
    }
  }

  async isProcessed(orderId: string): Promise<boolean> {
    try {
      const query = 'SELECT 1 FROM processed_orders WHERE order_id = ? LIMIT 1';
      const stmt = this.db.prepare(query);
      const row = stmt.get(orderId);
      const isProcessed = !!row;
      logger.debug('Idempotency check', { orderId, isProcessed });
      return isProcessed;
    } catch (err) {
      logger.error('Error checking order processing status:', err);
      throw err;
    }
  }

  async markAsProcessed(orderId: string): Promise<void> {
    try {
      const query = `
        INSERT OR IGNORE INTO processed_orders (order_id) 
        VALUES (?)
      `;
      const stmt = this.db.prepare(query);
      const result = stmt.run(orderId);
      logger.debug('Order marked as processed', { orderId, changes: result.changes });
    } catch (err) {
      logger.error('Error marking order as processed:', err);
      throw err;
    }
  }

  async removeProcessed(orderId: string): Promise<void> {
    try {
      const query = 'DELETE FROM processed_orders WHERE order_id = ?';
      const stmt = this.db.prepare(query);
      const result = stmt.run(orderId);
      logger.debug('Processed order record removed', { orderId, changes: result.changes });
    } catch (err) {
      logger.error('Error removing processed order:', err);
      throw err;
    }
  }

  async getProcessedCount(): Promise<number> {
    try {
      const query = 'SELECT COUNT(*) as count FROM processed_orders';
      const stmt = this.db.prepare(query);
      const row = stmt.get() as any;
      return row.count || 0;
    } catch (err) {
      logger.error('Error getting processed count:', err);
      throw err;
    }
  }

  close(): void {
    try {
      if (this.db) {
        this.db.close();
        logger.debug('Database connection closed');
      }
    } catch (err) {
      logger.error('Error closing database:', err);
    }
  }

  // Method untuk testing - clear all data
  async clearAll(): Promise<void> {
    try {
      const query = 'DELETE FROM processed_orders';
      const stmt = this.db.prepare(query);
      stmt.run();
      logger.debug('All processed orders cleared');
    } catch (err) {
      logger.error('Error clearing processed orders:', err);
      throw err;
    }
  }
}