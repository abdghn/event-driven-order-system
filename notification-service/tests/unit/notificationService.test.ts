import { NotificationService } from '../../src/services/notificationService';
import { OrderCreatedEvent } from '../../src/types';

// Mock logger first
jest.mock('../../src/utils/logger', () => ({
  logger: {
    info: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
    warn: jest.fn()
  }
}));

describe('NotificationService', () => {
  let notificationService: NotificationService;
  let mockConsoleLog: jest.SpyInstance;

  beforeEach(() => {
    // Create fresh mock for each test
    mockConsoleLog = jest.spyOn(console, 'log').mockImplementation(() => {});
    notificationService = new NotificationService();
  });

  afterEach(() => {
    // Restore all mocks after each test
    jest.restoreAllMocks();
  });

  describe('processOrderCreated', () => {
    it('should process order with single item', async () => {
      const event: OrderCreatedEvent = {
        type: 'order.created',
        version: 1,
        orderId: 'test-order-123',
        itemId: ['itemA'],
        createdAt: '2025-09-08T12:34:56.789Z'
      };

      await notificationService.processOrderCreated(event);

      expect(mockConsoleLog).toHaveBeenCalledTimes(1);
      expect(mockConsoleLog).toHaveBeenCalledWith(
        'notification.sent orderId=test-order-123 itemId=itemA'
      );
    });

    it('should process order with multiple items', async () => {
      const event: OrderCreatedEvent = {
        type: 'order.created',
        version: 1,
        orderId: 'test-order-456',
        itemId: ['itemA', 'itemB', 'itemC'],
        createdAt: '2025-09-08T12:34:56.789Z'
      };

      await notificationService.processOrderCreated(event);

      expect(mockConsoleLog).toHaveBeenCalledTimes(3);
      expect(mockConsoleLog).toHaveBeenNthCalledWith(1, 
        'notification.sent orderId=test-order-456 itemId=itemA'
      );
      expect(mockConsoleLog).toHaveBeenNthCalledWith(2, 
        'notification.sent orderId=test-order-456 itemId=itemB'
      );
      expect(mockConsoleLog).toHaveBeenNthCalledWith(3, 
        'notification.sent orderId=test-order-456 itemId=itemC'
      );
    });

    it('should process empty itemId array without errors', async () => {
      const event: OrderCreatedEvent = {
        type: 'order.created',
        version: 1,
        orderId: 'empty-order-789',
        itemId: [],
        createdAt: '2025-09-08T12:34:56.789Z'
      };

      await expect(notificationService.processOrderCreated(event)).resolves.not.toThrow();
      expect(mockConsoleLog).not.toHaveBeenCalled();
    });
  });

  describe('sendTestNotification', () => {
    it('should send test notification successfully', async () => {
      const orderId = 'test-order-999';
      const itemId = 'test-item';

      await notificationService.sendTestNotification(orderId, itemId);

      expect(mockConsoleLog).toHaveBeenCalledWith(
        `notification.sent orderId=${orderId} itemId=${itemId}`
      );
    });
  });

  describe('error handling', () => {
    it('should handle processing time simulation', async () => {
      const event: OrderCreatedEvent = {
        type: 'order.created',
        version: 1,
        orderId: 'timing-test-order',
        itemId: ['test-item'],
        createdAt: '2025-09-08T12:34:56.789Z'
      };

      const startTime = Date.now();
      await notificationService.processOrderCreated(event);
      const endTime = Date.now();
      
      // Should take at least 10ms due to simulation
      expect(endTime - startTime).toBeGreaterThanOrEqual(10);
      expect(mockConsoleLog).toHaveBeenCalledTimes(1);
    });
  });
});