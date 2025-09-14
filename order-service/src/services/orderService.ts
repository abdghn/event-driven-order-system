import { v4 as uuidv4 } from 'uuid';
import { IdempotencyService } from './idempotencyService';
import { EventPublisher } from './eventPublisher';
import { logger } from '../utils/logger';
import { OrderRequest, OrderCreatedEvent } from '../types';

export interface ProcessOrderResult {
  orderId: string;
  isDuplicate: boolean;
}

export class OrderService {
  private idempotencyService: IdempotencyService;
  private eventPublisher: EventPublisher;

  constructor() {
    this.idempotencyService = new IdempotencyService();
    this.eventPublisher = new EventPublisher();
  }

  async processOrder(request: OrderRequest): Promise<ProcessOrderResult> {
    // Generate orderId if not provided
    const orderId = request.orderId || uuidv4();
    
    logger.info('Processing order', { orderId, itemCount: request.itemId.length });

    // Check for duplicate orderId
    const isDuplicate = await this.idempotencyService.isProcessed(orderId);
    if (isDuplicate) {
      logger.warn('Duplicate order detected', { orderId });
      return { orderId, isDuplicate: true };
    }

    try {
      // Mark as processing to prevent race conditions
      await this.idempotencyService.markAsProcessed(orderId);
      
      // Create order event
      const orderEvent: OrderCreatedEvent = {
        type: 'order.created',
        version: 1,
        orderId,
        itemId: request.itemId,
        createdAt: new Date().toISOString()
      };

      // Publish event
      await this.eventPublisher.publishOrderCreated(orderEvent);
      
      logger.info('Order event published successfully', { 
        orderId, 
        eventType: orderEvent.type 
      });

      return { orderId, isDuplicate: false };
      
    } catch (error) {
      // Rollback idempotency record on failure
      await this.idempotencyService.removeProcessed(orderId);
      
      logger.error('Failed to process order, rolling back', { orderId, error });
      throw error;
    }
  }

  async isOrderProcessed(orderId: string): Promise<boolean> {
    return this.idempotencyService.isProcessed(orderId);
  }
}