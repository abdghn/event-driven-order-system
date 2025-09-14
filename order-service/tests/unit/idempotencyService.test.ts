import { IdempotencyService } from '../../src/services/idempotencyService';

describe('IdempotencyService', () => {
  let idempotencyService: IdempotencyService;

  beforeEach(() => {
    // Use in-memory database for testing - tidak akan impact file system
    idempotencyService = new IdempotencyService(':memory:');
  });

  afterEach(() => {
    // Always cleanup after each test
    if (idempotencyService) {
      idempotencyService.close();
    }
  });

  describe('isProcessed', () => {
    it('should return false for new orderId', async () => {
      const orderId = 'new-order-123';
      const result = await idempotencyService.isProcessed(orderId);
      expect(result).toBe(false);
    });

    it('should return true for processed orderId', async () => {
      const orderId = 'processed-order-456';
      
      // First mark as processed
      await idempotencyService.markAsProcessed(orderId);
      
      // Then check if it's processed
      const result = await idempotencyService.isProcessed(orderId);
      expect(result).toBe(true);
    });
  });

  describe('markAsProcessed', () => {
    it('should mark order as processed successfully', async () => {
      const orderId = 'order-to-process-789';
      
      // Initially should not be processed
      let isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(false);
      
      // Mark as processed
      await idempotencyService.markAsProcessed(orderId);
      
      // Should now be processed
      isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(true);
    });

    it('should handle duplicate markAsProcessed calls gracefully', async () => {
      const orderId = 'duplicate-order-101';
      
      // Mark as processed twice
      await idempotencyService.markAsProcessed(orderId);
      await idempotencyService.markAsProcessed(orderId);
      
      // Should still be processed only once
      const isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(true);
      
      const count = await idempotencyService.getProcessedCount();
      expect(count).toBe(1);
    });
  });

  describe('removeProcessed', () => {
    it('should remove processed order successfully', async () => {
      const orderId = 'order-to-remove-202';
      
      // Mark as processed first
      await idempotencyService.markAsProcessed(orderId);
      let isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(true);
      
      // Remove processed order
      await idempotencyService.removeProcessed(orderId);
      
      // Should no longer be processed
      isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(false);
    });

    it('should handle removing non-existent order gracefully', async () => {
      const orderId = 'non-existent-order-303';
      
      // Remove non-existent order should not throw error
      await expect(idempotencyService.removeProcessed(orderId)).resolves.not.toThrow();
      
      // Should still not be processed
      const isProcessed = await idempotencyService.isProcessed(orderId);
      expect(isProcessed).toBe(false);
    });
  });

  describe('getProcessedCount', () => {
    it('should return correct count of processed orders', async () => {
      // Initially should be 0
      let count = await idempotencyService.getProcessedCount();
      expect(count).toBe(0);
      
      // Add some processed orders
      await idempotencyService.markAsProcessed('order-1');
      await idempotencyService.markAsProcessed('order-2');
      await idempotencyService.markAsProcessed('order-3');
      
      // Count should be 3
      count = await idempotencyService.getProcessedCount();
      expect(count).toBe(3);
      
      // Remove one
      await idempotencyService.removeProcessed('order-2');
      
      // Count should be 2
      count = await idempotencyService.getProcessedCount();
      expect(count).toBe(2);
    });

    it('should return 0 for empty table', async () => {
      const count = await idempotencyService.getProcessedCount();
      expect(count).toBe(0);
    });
  });

  describe('clearAll', () => {
    it('should clear all processed orders', async () => {
      // Add some processed orders
      await idempotencyService.markAsProcessed('order-clear-1');
      await idempotencyService.markAsProcessed('order-clear-2');
      await idempotencyService.markAsProcessed('order-clear-3');
      
      // Verify they exist
      let count = await idempotencyService.getProcessedCount();
      expect(count).toBe(3);
      
      // Clear all
      await idempotencyService.clearAll();
      
      // Count should be 0
      count = await idempotencyService.getProcessedCount();
      expect(count).toBe(0);
      
      // Individual orders should not be processed anymore
      const isProcessed1 = await idempotencyService.isProcessed('order-clear-1');
      const isProcessed2 = await idempotencyService.isProcessed('order-clear-2');
      const isProcessed3 = await idempotencyService.isProcessed('order-clear-3');
      
      expect(isProcessed1).toBe(false);
      expect(isProcessed2).toBe(false);
      expect(isProcessed3).toBe(false);
    });
  });

  describe('database operations', () => {
    it('should handle multiple concurrent operations', async () => {
      const orderIds = ['concurrent-1', 'concurrent-2', 'concurrent-3', 'concurrent-4', 'concurrent-5'];
      
      // Mark all orders as processed concurrently
      await Promise.all(
        orderIds.map(orderId => idempotencyService.markAsProcessed(orderId))
      );
      
      // Check all orders are processed concurrently
      const results = await Promise.all(
        orderIds.map(orderId => idempotencyService.isProcessed(orderId))
      );
      
      // All should be true
      results.forEach(result => expect(result).toBe(true));
      
      // Count should be 5
      const count = await idempotencyService.getProcessedCount();
      expect(count).toBe(5);
    });

    it('should handle close operation properly', () => {
      // Close should not throw error
      expect(() => idempotencyService.close()).not.toThrow();
      
      // Multiple close calls should not throw error
      expect(() => idempotencyService.close()).not.toThrow();
    });
  });
});