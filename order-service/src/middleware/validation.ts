import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export interface OrderRequest {
  orderId?: string;
  itemId: string[];
}

export function validateOrderRequest(req: Request, res: Response, next: NextFunction): void {
  const { orderId, itemId } = req.body;

  // Validate itemId
  if (!itemId) {
    logger.warn('Validation failed: itemId is required');
    res.status(400).json({
      error: 'itemId is required'
    });
    return;
  }

  if (!Array.isArray(itemId)) {
    logger.warn('Validation failed: itemId must be an array');
    res.status(400).json({
      error: 'itemId must be an array'
    });
    return;
  }

  if (itemId.length === 0) {
    logger.warn('Validation failed: itemId cannot be empty');
    res.status(400).json({
      error: 'itemId must contain at least one item'
    });
    return;
  }

  // Validate each item in itemId array
  for (let i = 0; i < itemId.length; i++) {
    if (typeof itemId[i] !== 'string' || itemId[i].trim() === '') {
      logger.warn(`Validation failed: itemId[${i}] is not a valid string`);
      res.status(400).json({
        error: `itemId[${i}] must be a non-empty string`
      });
      return;
    }
  }

  // Validate orderId if provided
  if (orderId !== undefined) {
    if (typeof orderId !== 'string' || orderId.trim() === '') {
      logger.warn('Validation failed: orderId must be a non-empty string');
      res.status(400).json({
        error: 'orderId must be a non-empty string'
      });
      return;
    }

    // Optional: Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(orderId)) {
      logger.warn('Validation failed: orderId is not a valid UUID');
      res.status(400).json({
        error: 'orderId must be a valid UUID'
      });
      return;
    }
  }

  // Check for unexpected fields
  const allowedFields = ['orderId', 'itemId'];
  const requestFields = Object.keys(req.body);
  const unexpectedFields = requestFields.filter(field => !allowedFields.includes(field));
  
  if (unexpectedFields.length > 0) {
    logger.warn('Validation warning: unexpected fields found', { unexpectedFields });
    // Don't reject, just log warning for now
  }

  logger.debug('Order request validation passed', { 
    orderId, 
    itemCount: itemId.length 
  });

  next();
}