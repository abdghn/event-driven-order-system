# System Design Document

## 1. Overview and Goals

**Problem**: Build a scalable, event-driven order processing system that can handle order creation requests and send notifications for each item, with guaranteed delivery and idempotency.

**Primary Goals:**
- Process orders through REST API with guaranteed idempotency
- Publish order events asynchronously via message broker
- Send notifications for each item in the order
- Handle at-least-once delivery semantics safely
- Maintain loose coupling between services

**Success Criteria:**
- 202 responses for valid orders
- 409 responses for duplicate orders  
- All items get notification logs
- System survives service restarts
- No duplicate notifications on replay

**Non-Goals:**
- Real notification delivery (email/SMS)
- Authentication/authorization
- Payment processing
- Inventory management
- Complex order workflows

## 2. Architecture Overview

```mermaid
graph TB
    Client[Client] --> OrderAPI[Order Service<br/>:8080]
    OrderAPI --> SQLite[(SQLite<br/>Idempotency)]
    OrderAPI --> Redis[Redis Streams<br/>Message Broker]
    Redis --> NotificationSvc[Notification Service]
    NotificationSvc --> RedisCache[Redis<br/>Deduplication]
    NotificationSvc --> Logs[Console Logs<br/>notification.sent]
```

**Data Flow:**
1. Client sends POST /orders request
2. Order Service validates and checks for duplicates in SQLite
3. If new order, mark as processed and publish event to Redis Stream
4. Notification Service consumes event via consumer group
5. For each itemId, check deduplication and log notification
6. Acknowledge message to Redis

**Control Flow:**
- Synchronous: REST API request/response
- Asynchronous: Event publishing and consumption
- Idempotency: Database-backed duplicate detection

## 3. Components

### Order Service
**Responsibilities:**
- Expose POST /orders REST endpoint
- Validate request payload (itemId array, optional orderId)
- Generate UUID if orderId not provided
- Check idempotency via SQLite database
- Publish order.created events to Redis Streams
- Return 202/400/409 responses appropriately

**Key Endpoints:**
- `POST /orders` - Create order
- `GET /health` - Health check

**Data Validation:**
- itemId: required, non-empty string array
- orderId: optional, valid UUID format
- Reject requests with unexpected fields

### Notification Service
**Responsibilities:**
- Subscribe to order.created events via consumer group
- Process each itemId in the event payload
- Log notification.sent messages to console
- Implement deduplication to handle replay scenarios
- Acknowledge messages after successful processing

**Consumption Logic:**
- Use Redis consumer groups for fault tolerance
- Process messages in batches of 10
- Handle pending message recovery
- Block for 5 seconds when no new messages

**Idempotency:**
- Track processed messageId+orderId combinations in Redis SET
- Skip processing if already handled
- 24-hour TTL on deduplication records

### Message Broker
**Choice:** Redis Streams
- **Reasoning:** Balance of simplicity, persistence, and consumer group support
- **Topic:** `order.created` stream
- **Retention:** Persistent (survives restarts)
- **Acknowledgment:** Manual ack after processing
- **Consumer Groups:** `notification-service` with auto-failover

## 4. Interfaces and Contracts

### REST API

**POST /orders**
```json
Request:
{
  "orderId": "optional-uuid",
  "itemId": ["string", "string"]
}

Responses:
202: { "orderId": "uuid" }
400: { "error": "description" }
409: { "error": "duplicate orderId" }
```

**GET /health**
```json
200: {
  "status": "healthy",
  "timestamp": "iso-string",
  "service": "order-service", 
  "version": "1.0.0"
}
```

### Event Schema

**order.created Event**
```json
{
  "type": "order.created",
  "version": 1,
  "orderId": "uuid",
  "itemId": ["string", "string"],
  "createdAt": "2025-09-08T12:34:56.789Z"
}
```

**Delivery Semantics:**
- At-least-once delivery via Redis Streams
- Consumer groups ensure no message loss
- Messages persist across service restarts
- Manual acknowledgment after processing

## 5. Sequence and Data Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant OS as Order Service
    participant DB as SQLite
    participant RS as Redis Streams
    participant NS as Notification Service
    participant RC as Redis Cache
    
    C->>OS: POST /orders
    OS->>DB: Check idempotency
    DB-->>OS: Not duplicate
    OS->>DB: Mark as processed
    OS->>RS: Publish order.created
    OS-->>C: 202 {"orderId": "uuid"}
    
    RS->>NS: Consume event
    NS->>RC: Check deduplication
    RC-->>NS: Not processed
    NS->>RC: Mark as processed
    
    loop For each itemId
        NS->>NS: Log notification.sent
    end
    
    NS->>RS: Acknowledge message
```

**Success Path Example Logs:**
```
[Order Service]
2025-09-08T12:34:56.789Z [info] Processing order orderId=abc-123 itemCount=2
2025-09-08T12:34:56.790Z [info] Order event published orderId=abc-123

[Notification Service]  
2025-09-08T12:34:56.800Z [info] Processing order created event orderId=abc-123
notification.sent orderId=abc-123 itemId=itemA
notification.sent orderId=abc-123 itemId=itemB
```

**Error Path Example:**
```
[Order Service]
2025-09-08T12:35:00.123Z [warn] Duplicate order detected orderId=abc-123
2025-09-08T12:35:00.124Z [info] Returning 409 for duplicate order
```

## 6. Reliability and Fault Tolerance

### Idempotency Strategy

**Order Service:**
- SQLite table `processed_orders` with orderId primary key
- Check before processing, insert on success
- Rollback on event publishing failure
- Survives service restarts via persistent storage

**Notification Service:**
- Redis SET tracking `messageId:orderId` combinations
- Check before processing each event
- 24-hour TTL to prevent unbounded growth
- Handles consumer restart and message replay

### Retry/Back-off
- Redis consumer groups provide automatic retry
- Pending messages recovered after 30s timeout
- Failed messages claimed by other consumers
- No exponential backoff implemented (future enhancement)

### Dead Letter Queue
- Not implemented in core version
- Would add DLQ for messages failed multiple times
- Redis Streams support message claiming for this

### Broker Outages
- Order Service: Returns 500 if can't publish event
- Notification Service: Reconnects automatically via Redis client
- Consumer group preserves position during outages

## 7. Scalability and Performance

### Throughput Assumptions
- Target: 1000 orders/hour initially
- Average 2 items per order = 2000 notifications/hour
- Current single-instance design supports this load

### Bottlenecks
- **SQLite writes**: ~1000 TPS limit for idempotency checks
- **Redis publishing**: ~10K TPS capacity
- **Notification processing**: CPU-bound, ~5000/sec per instance

### Horizontal Scaling Strategy

**Order Service:**
- Deploy multiple instances behind load balancer
- Shared SQLite won't work - migrate to PostgreSQL
- Redis publishing scales horizontally

**Notification Service:**
- Consumer groups automatically distribute load
- Add instances with same consumer group name
- Each instance processes different messages

**Partitioning:**
- Redis Streams can be partitioned by orderId hash
- Route similar orders to same partition for efficiency

**1M Orders/Day Scaling:**
- ~12 orders/second average, ~100 orders/second peak
- 3-5 Order Service instances with PostgreSQL
- 10-20 Notification Service instances  
- Redis cluster for high availability
- Load balancer with health checks

## 8. Security and Compliance

### Secrets and Configs
- Database path via environment variable
- Redis URL via environment variable  
- No hardcoded credentials in code
- Docker secrets for sensitive data in production

### AuthN/AuthZ Assumptions
- No authentication implemented (internal service assumption)
- Rate limiting enabled (100 requests/15min per IP)
- Input validation prevents injection attacks
- CORS enabled for browser clients

### Data Privacy
- No PII in order data
- Structured logging avoids sensitive data leakage
- Database encryption at rest (future enhancement)

## 9. Observability

### Logging Approach
- **Structured JSON logging** in production
- **Human-readable** in development  
- **Log levels:** debug, info, warn, error
- **Context:** orderId, itemId, timestamps in all relevant logs

### Metrics to Emit
- `orders_received_total` - Counter of incoming requests
- `orders_processed_total{status}` - Counter by response code  
- `event_publishing_duration_ms` - Histogram of publish latency
- `notifications_sent_total` - Counter of sent notifications
- `consumer_lag_messages` - Gauge of unprocessed messages
- `database_connection_errors` - Counter of DB issues

### Traces to Emit
- Order processing span (validation → publish → response)
- Event consumption span (consume → process → ack)
- Database operation traces
- Redis operation traces

### Production Alerting
- **Error rate > 5%** in 5 minutes
- **Response latency p95 > 1s** 
- **Consumer lag > 1000 messages**
- **Database connection failures**
- **Redis connection failures**

## 10. Deployment and Operations

### Local Development
```yaml
# docker-compose.yml provides:
# - Redis with persistence
# - Order Service with SQLite volume
# - Notification Service
# - Health checks for all services
```

### Production Deployment Strategy
- **Container orchestration:** Kubernetes or ECS
- **Service discovery:** Built-in load balancer
- **Configuration:** ConfigMaps/environment variables
- **Secrets:** Kubernetes secrets or AWS SSM
- **Monitoring:** Prometheus + Grafana
- **Logging:** ELK stack or CloudWatch

### Config Management
```yaml
order-service:
  replicas: 3
  resources:
    memory: 512Mi
    cpu: 0.5
  env:
    - DB_CONNECTION_STRING: postgresql://...
    - REDIS_URL: redis://cluster.domain:6379

notification-service:  
  replicas: 10
  resources:
    memory: 256Mi
    cpu: 0.25
```

## 11. Trade-offs and Alternatives

### Message Broker Alternatives
- **Apache Kafka**: More complex but better for high throughput
- **RabbitMQ**: More features but additional operational overhead  
- **AWS SQS**: Managed service but vendor lock-in
- **Chosen Redis**: Best balance of simplicity and features for this scale

### Database Alternatives
- **PostgreSQL**: Better for production, more complex for demo
- **Redis**: Faster but less durable than SQLite
- **In-memory**: Simple but loses data on restart
- **Chosen SQLite**: Durable, simple, sufficient for demo scale

### Architecture Alternatives
- **Synchronous notifications**: Simpler but couples services tightly
- **Webhook delivery**: More realistic but requires external services
- **Message queue per service**: More isolation but operational complexity

### Key Trade-offs
- **Consistency vs Performance**: Chose eventual consistency for better performance
- **Complexity vs Features**: Minimal viable implementation over full production features  
- **Development speed vs Production readiness**: Prioritized working demo over all production concerns

## 12. Risks and Mitigations

### Top Risks

**Risk 1: Message Loss**
- *Scenario*: Redis crashes during event publishing
- *Mitigation*: Redis persistence enabled, consumer groups track position
- *Residual Risk*: Low - Redis is very stable

**Risk 2: Duplicate Notifications**  
- *Scenario*: Consumer crashes after processing but before ack
- *Mitigation*: Deduplication tracking in Redis, idempotent log operations
- *Residual Risk*: Low - comprehensive deduplication implemented

**Risk 3: SQLite Corruption**
- *Scenario*: File system issues corrupt idempotency database
- *Mitigation*: Database backups, WAL mode enabled
- *Residual Risk*: Medium - single point of failure

**Risk 4: Redis Memory Growth**
- *Scenario*: Streams and deduplication sets grow unbounded
- *Mitigation*: TTL on deduplication data, stream trimming policies
- *Residual Risk*: Low - automatic cleanup implemented

**Risk 5: Consumer Lag**
- *Scenario*: High order volume overwhelms notification processing
- *Mitigation*: Horizontal scaling, consumer group load distribution
- *Residual Risk*: Medium - requires monitoring and scaling

## 13. Future Work

### Next Features (Priority Order)

**1. Dead Letter Queue (High Impact)**
- Handle messages that fail multiple times
- Prevent poison messages from blocking processing
- *Expected Impact*: Improved reliability

**2. Metrics and Monitoring (High Impact)**
- Prometheus metrics endpoint
- Grafana dashboards  
- Alert rules for production
- *Expected Impact*: Better operational visibility

**3. Database Migration (Medium Impact)**  
- Replace SQLite with PostgreSQL
- Enable true horizontal scaling
- Add connection pooling
- *Expected Impact*: Support for higher throughput

**4. Circuit Breaker (Medium Impact)**
- Fail fast when downstream services are down
- Prevent cascading failures
- *Expected Impact*: Better fault isolation

**5. Message Encryption (Low Impact)**
- Encrypt sensitive event data
- Key rotation support
- *Expected Impact*: Enhanced security compliance

### Performance Improvements
- Connection pooling for database
- Batch processing for notifications  
- Stream partitioning for parallel processing
- Caching layer for frequent queries

### Operational Enhancements
- Blue-green deployment support
- Automated rollback on health check failures
- Chaos engineering test suite
- Performance regression testing

---

## Design Prompt Answers

### How would you scale the system to 1M orders per day?

**Traffic Analysis:**
- 1M orders/day = ~12 orders/second average, ~100 orders/second peak
- Assuming 2 items per order = 2M notifications/day

**Scaling Strategy:**
1. **Order Service**: 5-10 instances behind load balancer with PostgreSQL
2. **Notification Service**: 20-50 consumer instances in same consumer group  
3. **Redis**: Cluster mode with 3-6 nodes for high availability
4. **Database**: PostgreSQL with read replicas, connection pooling
5. **Infrastructure**: Kubernetes with auto-scaling based on CPU/memory

### What failure modes are you protecting against, and how?

1. **Duplicate Orders**: SQLite idempotency tracking, 409 responses
2. **Message Loss**: Redis persistence, consumer groups, manual acknowledgment
3. **Duplicate Notifications**: Message deduplication via Redis SET
4. **Service Crashes**: Consumer groups resume from last position
5. **Network Partitions**: Redis reconnection logic, graceful degradation
6. **Database Corruption**: WAL mode, potential backup strategy
7. **High Memory Usage**: TTL on deduplication data, stream trimming

### Which metrics and traces would you emit to detect problems early?

**Key Metrics:**
- `http_requests_total{endpoint, status}` - API usage and error rates
- `order_processing_duration_seconds` - End-to-end latency
- `events_published_total{status}` - Event publishing success/failure
- `consumer_lag_messages` - Processing backlog
- `notifications_sent_total` - Processing throughput
- `database_operations_total{operation, status}` - DB health
- `redis_connection_errors_total` - Broker connectivity

**Critical Traces:**
- Order request → validation → idempotency check → event publish → response
- Event consume → deduplication → notification processing → acknowledgment  
- Database query spans with connection pool metrics
- Redis publish/consume spans with latency tracking

**Alerting Thresholds:**
- Error rate > 5% over 5 minutes
- P95 latency > 1 second
- Consumer lag > 1000 messages  
- Database connection pool exhaustion