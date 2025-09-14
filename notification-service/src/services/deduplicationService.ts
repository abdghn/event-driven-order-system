import { redisClient } from '../config/redis';
import { logger } from '../utils/logger';

const PROCESSED_MESSAGES_SET = 'notification:processed';
const TTL_SECONDS = 24 * 60 * 60; // 24 hours

export class DeduplicationService {

  /**
   * Check if a message has already been processed
   * Uses Redis SET to track processed messageId + orderId combinations
   */
  async isProcessed(messageId: string, orderId: string): Promise<boolean> {
    try {
      const key = this.generateDeduplicationKey(messageId, orderId);
      const exists = await redisClient.sIsMember(PROCESSED_MESSAGES_SET, key);
      
      logger.debug('Deduplication check', { messageId, orderId, exists });
      return exists;
      
    } catch (error) {
      logger.error('Error checking message processing status:', error);
      // On error, assume not processed to avoid losing messages
      return false;
    }
  }

  /**
   * Mark a message as processed
   */
  async markAsProcessed(messageId: string, orderId: string): Promise<void> {
    try {
      const key = this.generateDeduplicationKey(messageId, orderId);
      
      // Add to set with expiration
      await redisClient.sAdd(PROCESSED_MESSAGES_SET, key);
      await redisClient.expire(PROCESSED_MESSAGES_SET, TTL_SECONDS);
      
      logger.debug('Message marked as processed', { messageId, orderId, key });
      
    } catch (error) {
      logger.error('Error marking message as processed:', error);
      throw error;
    }
  }

  /**
   * Generate a unique key for deduplication
   * Format: messageId:orderId
   */
  private generateDeduplicationKey(messageId: string, orderId: string): string {
    return `${messageId}:${orderId}`;
  }

  /**
   * Get count of processed messages (for monitoring)
   */
  async getProcessedCount(): Promise<number> {
    try {
      return await redisClient.sCard(PROCESSED_MESSAGES_SET);
    } catch (error) {
      logger.error('Error getting processed count:', error);
      return 0;
    }
  }

  /**
   * Clear all processed messages (for testing)
   */
  async clearProcessed(): Promise<void> {
    try {
      await redisClient.del(PROCESSED_MESSAGES_SET);
      logger.debug('Cleared all processed messages');
    } catch (error) {
      logger.error('Error clearing processed messages:', error);
      throw error;
    }
  }

  /**
   * Check if a specific order has been processed (any message)
   */
  async isOrderProcessed(orderId: string): Promise<boolean> {
    try {
      const members = await redisClient.sMembers(PROCESSED_MESSAGES_SET);
      return members.some(member => member.endsWith(`:${orderId}`));
    } catch (error) {
      logger.error('Error checking order processing status:', error);
      return false;
    }
  }
}