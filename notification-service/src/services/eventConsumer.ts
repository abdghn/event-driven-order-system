import { redisClient } from '../config/redis';
import { NotificationService } from './notificationService';
import { DeduplicationService } from './deduplicationService';
import { logger } from '../utils/logger';
import { OrderCreatedEvent } from '../types';

const STREAM_NAME = 'order.created';
const CONSUMER_GROUP = 'notification-service';
const CONSUMER_NAME = `notification-consumer-${process.pid}`;

export class EventConsumer {
  private notificationService: NotificationService;
  private deduplicationService: DeduplicationService;
  private isRunning = false;

  constructor() {
    this.notificationService = new NotificationService();
    this.deduplicationService = new DeduplicationService();
  }

  async start(): Promise<void> {
    try {
      // Create consumer group if it doesn't exist
      await this.createConsumerGroup();
      
      this.isRunning = true;
      logger.info('Event consumer started', { 
        streamName: STREAM_NAME,
        consumerGroup: CONSUMER_GROUP,
        consumerName: CONSUMER_NAME 
      });

      // Start consuming events
      await this.consumeEvents();
      
    } catch (error) {
      logger.error('Failed to start event consumer:', error);
      throw error;
    }
  }

  private async createConsumerGroup(): Promise<void> {
    try {
      await redisClient.xGroupCreate(STREAM_NAME, CONSUMER_GROUP, '0', {
        MKSTREAM: true
      });
      logger.info('Consumer group created', { group: CONSUMER_GROUP });
    } catch (error: any) {
      // Group already exists
      if (error.message.includes('BUSYGROUP')) {
        logger.debug('Consumer group already exists', { group: CONSUMER_GROUP });
      } else {
        throw error;
      }
    }
  }

  private async consumeEvents(): Promise<void> {
    while (this.isRunning) {
      try {
        // Read from stream with consumer group
        const results = await redisClient.xReadGroup(
          CONSUMER_GROUP,
          CONSUMER_NAME,
          [
            {
              key: STREAM_NAME,
              id: '>' // Only new messages
            }
          ],
          {
            COUNT: 10,
            BLOCK: 5000 // Block for 5 seconds if no messages
          }
        );

        if (results && results.length > 0) {
          for (const streamResult of results) {
            for (const message of streamResult.messages) {
              await this.processMessage(message.id, message.message);
            }
          }
        }

        // Process pending messages (unacknowledged)
        await this.processPendingMessages();

      } catch (error) {
        logger.error('Error in event consumption loop:', error);
        
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
  }

  private async processMessage(messageId: string, messageData: any): Promise<void> {
    try {
      logger.debug('Processing message', { messageId, messageData });

      // Parse event data
      const event: OrderCreatedEvent = {
        type: messageData.type,
        version: parseInt(messageData.version) as 1,
        orderId: messageData.orderId,
        itemId: JSON.parse(messageData.itemId),
        createdAt: messageData.createdAt
      };

      // Check for duplicate processing
      const isDuplicate = await this.deduplicationService.isProcessed(messageId, event.orderId);
      if (isDuplicate) {
        logger.warn('Duplicate message detected, skipping', { messageId, orderId: event.orderId });
        await this.acknowledgeMessage(messageId);
        return;
      }

      // Mark as processing
      await this.deduplicationService.markAsProcessed(messageId, event.orderId);

      // Process notification
      await this.notificationService.processOrderCreated(event);
      
      // Acknowledge message
      await this.acknowledgeMessage(messageId);
      
      logger.info('Message processed successfully', { 
        messageId, 
        orderId: event.orderId,
        itemCount: event.itemId.length 
      });

    } catch (error) {
      logger.error('Failed to process message', { messageId, error });
      
      // Could implement retry logic here
      // For now, we'll acknowledge to avoid infinite reprocessing
      await this.acknowledgeMessage(messageId);
    }
  }

  private async processPendingMessages(): Promise<void> {
    try {
      const pendingInfo = await redisClient.xPending(STREAM_NAME, CONSUMER_GROUP);
      
      if (pendingInfo.pending > 0) {
        logger.info('Processing pending messages', { pending: pendingInfo.pending });
        
        const pendingMessages = await redisClient.xPendingRange(
          STREAM_NAME,
          CONSUMER_GROUP,
          '-',
          '+',
          10
        );

        for (const pending of pendingMessages) {
          // Process messages that have been pending for more than 30 seconds
          if (pending.millisecondsSinceLastDelivery > 30000) {
            logger.warn('Reprocessing stale pending message', { 
              messageId: pending.id,
              millisecondsSinceLastDelivery: pending.millisecondsSinceLastDelivery 
            });
            
            // Claim the message and reprocess
            const claimed = await redisClient.xClaim(
              STREAM_NAME,
              CONSUMER_GROUP,
              CONSUMER_NAME,
              30000, // Min idle time
              [pending.id]
            );

            for (const message of claimed) {
              await this.processMessage(message!.id, message?.message);
            }
          }
        }
      }
    } catch (error) {
      logger.error('Error processing pending messages:', error);
    }
  }

  private async acknowledgeMessage(messageId: string): Promise<void> {
    try {
      await redisClient.xAck(STREAM_NAME, CONSUMER_GROUP, messageId);
      logger.debug('Message acknowledged', { messageId });
    } catch (error) {
      logger.error('Failed to acknowledge message', { messageId, error });
    }
  }

  async stop(): Promise<void> {
    logger.info('Stopping event consumer');
    this.isRunning = false;
  }

  async getConsumerInfo(): Promise<any> {
    try {
      return await redisClient.xInfoGroups(STREAM_NAME);
    } catch (error) {
      logger.error('Failed to get consumer info:', error);
      return null;
    }
  }
}