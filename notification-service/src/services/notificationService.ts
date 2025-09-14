import { logger } from '../utils/logger';
import { OrderCreatedEvent } from '../types';

export class NotificationService {
  
  async processOrderCreated(event: OrderCreatedEvent): Promise<void> {
    logger.info('Processing order created event', { 
      orderId: event.orderId, 
      itemCount: event.itemId.length 
    });

    // Process each item in the order
    for (const itemId of event.itemId) {
      await this.sendNotificationForItem(event.orderId, itemId);
    }

    logger.info('All notifications processed for order', { 
      orderId: event.orderId,
      itemCount: event.itemId.length
    });
  }

  private async sendNotificationForItem(orderId: string, itemId: string): Promise<void> {
    // Simulate notification processing time
    await this.simulateProcessingTime();
    
    // Log the notification (as per requirement)
    console.log(`notification.sent orderId=${orderId} itemId=${itemId}`);
    
    // Also log via Winston for structured logging
    logger.info('Notification sent', { 
      orderId, 
      itemId,
      timestamp: new Date().toISOString(),
      action: 'notification.sent'
    });
  }

  private async simulateProcessingTime(): Promise<void> {
    // Simulate 10-50ms processing time
    const delay = Math.floor(Math.random() * 40) + 10;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  // Method for testing purposes
  async sendTestNotification(orderId: string, itemId: string): Promise<void> {
    await this.sendNotificationForItem(orderId, itemId);
  }
}