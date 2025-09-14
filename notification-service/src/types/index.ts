// Event types
export interface OrderCreatedEvent {
  type: 'order.created';
  version: 1;
  orderId: string;
  itemId: string[];
  createdAt: string;
}

// Redis message format
export interface RedisStreamMessage {
  id: string;
  message: {
    type: string;
    version: string;
    orderId: string;
    itemId: string;
    createdAt: string;
    publishedAt: string;
  };
}