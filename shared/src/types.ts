// Order related types
export interface OrderRequest {
  orderId?: string;
  itemId: string[];
}

export interface OrderResponse {
  orderId: string;
}

export interface ErrorResponse {
  error: string;
  timestamp?: string;
}

export interface OrderCreatedEvent {
  type: 'order.created';
  version: 1;
  orderId: string;
  itemId: string[];
  createdAt: string;
}

// Health check types
export interface HealthCheckResponse {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  service: string;
  version: string;
  details?: any;
}