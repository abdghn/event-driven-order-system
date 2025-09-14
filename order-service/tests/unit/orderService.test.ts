import { OrderService } from '../../src/services/orderService';
import { IdempotencyService } from '../../src/services/idempotencyService';
import { EventPublisher } from '../../src/services/eventPublisher';

// Mock dependencies
jest.mock('../../src/services/idempotencyService');
jest.mock('../../src/services/eventPublisher');
jest.mock('../../src/utils/logger');
jest.mock('sqlite3', () => {
  return jest.fn().mockImplementation(() => ({
    exec: jest.fn(),
    prepare: jest.fn().mockReturnValue({
      get: jest.fn(),
      run: jest.fn(),
    }),
    close: jest.fn(),
  }));
});

describe('OrderService', () => {
  let orderService: OrderService;
  let mockIdempotencyService: jest.Mocked<IdempotencyService>;
  let mockEventPublisher: jest.Mocked<EventPublisher>;

  beforeEach(() => {
    // Clear all mocks
    jest.clearAllMocks();
    
    // Create mocked instances
    mockIdempotencyService = new IdempotencyService() as jest.Mocked<IdempotencyService>;
    mockEventPublisher = new EventPublisher() as jest.Mocked<EventPublisher>;
    
    // Create order service instance
    orderService = new OrderService();
    
    // Replace private properties with mocks
    (orderService as any).idempotencyService = mockIdempotencyService;
    (orderService as any).eventPublisher = mockEventPublisher;
  });

  describe('processOrder', () => {
    it('should process a new order successfully', async () => {
      // Arrange
      const orderRequest = {
        orderId: 'test-order-123',
        itemId: ['item1', 'item2']
      };

      mockIdempotencyService.isProcessed.mockResolvedValue(false);
      mockIdempotencyService.markAsProcessed.mockResolvedValue();
      mockEventPublisher.publishOrderCreated.mockResolvedValue();

      // Act
      const result = await orderService.processOrder(orderRequest);

      // Assert
      expect(result).toEqual({
        orderId: 'test-order-123',
        isDuplicate: false
      });

      expect(mockIdempotencyService.isProcessed).toHaveBeenCalledWith('test-order-123');
      expect(mockIdempotencyService.markAsProcessed).toHaveBeenCalledWith('test-order-123');
      expect(mockEventPublisher.publishOrderCreated).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'order.created',
          version: 1,
          orderId: 'test-order-123',
          itemId: ['item1', 'item2']
        })
      );
    });

    it('should generate orderId when not provided', async () => {
      // Arrange
      const orderRequest = {
        itemId: ['item1', 'item2']
      };

      mockIdempotencyService.isProcessed.mockResolvedValue(false);
      mockIdempotencyService.markAsProcessed.mockResolvedValue();
      mockEventPublisher.publishOrderCreated.mockResolvedValue();

      // Act
      const result = await orderService.processOrder(orderRequest);

      // Assert
      expect(result.orderId).toBeDefined();
      expect(result.orderId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      expect(result.isDuplicate).toBe(false);
    });

    it('should handle duplicate order correctly', async () => {
      // Arrange
      const orderRequest = {
        orderId: 'duplicate-order-123',
        itemId: ['item1']
      };

      mockIdempotencyService.isProcessed.mockResolvedValue(true);

      // Act
      const result = await orderService.processOrder(orderRequest);

      // Assert
      expect(result).toEqual({
        orderId: 'duplicate-order-123',
        isDuplicate: true
      });

      expect(mockIdempotencyService.isProcessed).toHaveBeenCalledWith('duplicate-order-123');
      expect(mockIdempotencyService.markAsProcessed).not.toHaveBeenCalled();
      expect(mockEventPublisher.publishOrderCreated).not.toHaveBeenCalled();
    });

    it('should rollback on event publishing failure', async () => {
      // Arrange
      const orderRequest = {
        orderId: 'test-order-fail',
        itemId: ['item1']
      };

      mockIdempotencyService.isProcessed.mockResolvedValue(false);
      mockIdempotencyService.markAsProcessed.mockResolvedValue();
      mockIdempotencyService.removeProcessed.mockResolvedValue();
      mockEventPublisher.publishOrderCreated.mockRejectedValue(new Error('Publishing failed'));

      // Act & Assert
      await expect(orderService.processOrder(orderRequest)).rejects.toThrow('Publishing failed');
      
      expect(mockIdempotencyService.removeProcessed).toHaveBeenCalledWith('test-order-fail');
    });
  });

  describe('isOrderProcessed', () => {
    it('should check if order is processed', async () => {
      // Arrange
      const orderId = 'test-order-123';
      mockIdempotencyService.isProcessed.mockResolvedValue(true);

      // Act
      const result = await orderService.isOrderProcessed(orderId);

      // Assert
      expect(result).toBe(true);
      expect(mockIdempotencyService.isProcessed).toHaveBeenCalledWith(orderId);
    });
  });
});