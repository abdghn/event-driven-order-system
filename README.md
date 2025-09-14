# Event-Driven Order Processing System

A microservices-based order processing system demonstrating event-driven architecture with guaranteed message delivery and idempotency.

## 🏗️ System Architecture

```
┌─────────────────┐    Redis Streams     ┌─────────────────────┐
│   Order Service │ ──────────────────► │ Notification Service │
│                 │                     │                     │
│ • REST API      │ ◄─────────────────── │ • Event Consumer    │
│ • Validation    │                     │ • Deduplication     │
│ • Idempotency   │                     │ • Notification Log  │
│ • Event Publish │                     │                     │
└─────────────────┘                     └─────────────────────┘
         │                                          │
         ▼                                          ▼
┌─────────────────┐                     ┌─────────────────────┐
│   SQLite DB     │                     │    Redis Cache      │
│                 │                     │                     │
│ • Order History │                     │ • Message Tracking  │
│ • Idempotency   │                     │ • Consumer Groups   │
└─────────────────┘                     └─────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 18+ (for local development)

### One-Command Startup

```bash
# Start the entire system
make run

# Or using docker-compose directly
docker-compose up --build

# Run in background
make run-detached
```

### Test the System

```bash
# Send a sample order
make sample

# Or manually:
curl -X POST http://localhost:8080/orders \
  -H "Content-Type: application/json" \
  -d '{"itemId":["itemA","itemB","itemC"]}'
```

Expected output in notification service logs:
```
notification.sent orderId=<generated-uuid> itemId=itemA
notification.sent orderId=<generated-uuid> itemId=itemB  
notification.sent orderId=<generated-uuid> itemId=itemC
```

## 📡 API Reference

### Create Order
```http
POST /orders
Content-Type: application/json

{
  "orderId": "optional-uuid",
  "itemId": ["item1", "item2", "item3"]
}
```

**Responses:**
- `202 Accepted`: Order processed successfully
- `400 Bad Request`: Invalid request payload
- `409 Conflict`: Duplicate orderId

### Health Check
```http
GET /orders/health
```

## 🧪 Testing

```bash
# Run all tests
make test

# Run individual service tests
cd order-service && npm test
cd notification-service && npm test

# Run with coverage
cd order-service && npm run test:coverage
```

## 📊 Event Schema

### Order Created Event
```json
{
  "type": "order.created",
  "version": 1,
  "orderId": "uuid",
  "itemId": ["string", "string"],
  "createdAt": "2025-09-08T12:34:56.789Z"
}
```

## 🔧 Configuration

### Environment Variables

**Order Service:**
- `PORT`: HTTP port (default: 8080)
- `REDIS_URL`: Redis connection string
- `DB_PATH`: SQLite database path
- `LOG_LEVEL`: Logging level (debug, info, warn, error)

**Notification Service:**
- `REDIS_URL`: Redis connection string
- `LOG_LEVEL`: Logging level

## 🔍 Monitoring & Observability

### Health Checks
- Order Service: `http://localhost:8080/health`
- Redis: Built-in Docker Compose health check

### Logs
```bash
# View all service logs
make logs

# View specific service logs
docker-compose logs -f order-service
docker-compose logs -f notification-service
```

### Key Metrics to Monitor
- Order processing rate
- Event publishing latency
- Consumer lag
- Error rates
- Database connection health

## 🛡️ Reliability Features

### Idempotency
- **Order Service**: SQLite-backed duplicate order detection
- **Notification Service**: Redis-based message deduplication

### Fault Tolerance
- Consumer group with automatic failover
- Message acknowledgment after processing
- Pending message recovery
- Graceful shutdown handling

### At-Least-Once Delivery
- Redis Streams consumer groups
- Message replay capability
- Automatic retry on consumer failure

## 🚦 Operations

### Start System
```bash
make run
```

### Stop System
```bash
make stop
```

### Clean Everything
```bash
make clean
```

### View System Health
```bash
make health
```

## 🏭 Production Considerations

### Scaling
- **Horizontal**: Add more notification service instances
- **Partitioning**: Use Redis cluster for higher throughput
- **Load Balancing**: Place load balancer in front of order service

### Security
- API rate limiting enabled
- Input validation on all endpoints
- No sensitive data in logs
- Non-root Docker containers

### Monitoring
- Structured JSON logging
- Health check endpoints
- Redis monitoring via INFO commands

## 📁 Project Structure

```
├── order-service/          # REST API & event publisher
├── notification-service/   # Event consumer & notifications
├── shared/                 # Common types & utilities
├── tests/                  # Integration & E2E tests
├── docker-compose.yml      # Container orchestration
└── Makefile               # Development commands
```

## 🔧 Development

### Local Development
```bash
# Install dependencies
make install

# Run in development mode
make dev
```

### Code Quality
```bash
# Lint code
npm run lint

# Format code
npm run format
```

## 🐛 Troubleshooting

### Common Issues

**Order Service won't start:**
- Check Redis connectivity
- Verify SQLite database permissions
- Check port 8080 availability

**Notifications not appearing:**
- Verify Redis Streams are being created
- Check consumer group status
- Review notification service logs

**Performance Issues:**
- Monitor Redis memory usage
- Check SQLite database size
- Review consumer processing rate

### Debug Commands
```bash
# Check Redis streams
docker exec -it <redis-container> redis-cli XINFO STREAM order.created

# Check consumer groups  
docker exec -it <redis-container> redis-cli XINFO GROUPS order.created

# Check SQLite data
sqlite3 ./data/orders.db "SELECT * FROM processed_orders;"
```

## 📞 Support

For issues and questions:
1. Check the troubleshooting section
2. Review service logs
3. Verify system health endpoints
4. Check Redis and database connectivity