import { redisClient } from '../config/redis';
import { logger } from '../utils/logger';
import { OrderCreatedEvent } from '../types';

const ORDER_CREATED_STREAM = 'order.created';

export class EventPublisher {
  
  async publishOrderCreated(event: OrderCreatedEvent): Promise<void> {
    try {
      const eventId = await redisClient.xAdd(
        ORDER_CREATED_STREAM,
        '*',
        {
          type: event.type,
          version: event.version.toString(),
          orderId: event.orderId,
          itemId: JSON.stringify(event.itemId),
          createdAt: event.createdAt,
          publishedAt: new Date().toISOString()
        }
      );

      logger.info('Event published successfully', {
        stream: ORDER_CREATED_STREAM,
        eventId,
        orderId: event.orderId,
        itemCount: event.itemId.length
      });

    } catch (error) {
      logger.error('Failed to publish event', {
        stream: ORDER_CREATED_STREAM,
        orderId: event.orderId,
        error: error instanceof Error ? error.message : error
      });
      
      throw new Error(`Event publishing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  async getStreamLength(streamName: string = ORDER_CREATED_STREAM): Promise<number> {
    try {
      return await redisClient.xLen(streamName);
    } catch (error) {
      logger.error('Failed to get stream length:', error);
      return 0;
    }
  }

  async getStreamInfo(streamName: string = ORDER_CREATED_STREAM): Promise<any> {
    try {
      return await redisClient.xInfoStream(streamName);
    } catch (error) {
      logger.error('Failed to get stream info:', error);
      return null;
    }
  }
}