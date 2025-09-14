import express from 'express';
import { validateOrderRequest } from '../middleware/validation';
import { OrderService } from '../services/orderService';
import { logger } from '../utils/logger';

const router = express.Router();
const orderService = new OrderService();

router.post('/', validateOrderRequest, async (req, res): Promise<void> => {
  try {
    const { orderId, itemId } = req.body;
    
    logger.info('Processing order request', { orderId, itemCount: itemId.length });
    
    const result = await orderService.processOrder({ orderId, itemId });
    
    if (result.isDuplicate) {
      res.status(409).json({
        error: 'duplicate orderId',
        orderId: result.orderId
      });
      return;
    }
    
    logger.info('Order processed successfully', { 
      orderId: result.orderId, 
      itemCount: itemId.length 
    });
    
    res.status(202).json({
      orderId: result.orderId
    });
    
  } catch (error) {
    logger.error('Order processing failed:', error);
    
    if (error instanceof Error) {
      res.status(400).json({
        error: error.message
      });
      return;
    }
    
    res.status(500).json({
      error: 'Internal server error'
    });
  }
});

export default router;