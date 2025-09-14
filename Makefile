.PHONY: run build test clean logs stop

# Start the entire system
	@echo "Starting Event-Driven Order Processing System..."
	docker-compose up --build


run-detached:
	@echo "Starting system in background..."
	docker-compose up --build -d


test:
	@echo "🧪 Running tests..."
	cd order-service && npm test
	cd notification-service && npm test
	@echo "Running E2E tests..."
	cd tests && npm test


logs:
	docker-compose logs -f


stop:
	@echo "Stopping services..."
	docker-compose down


clean:
	@echo "🧹 Cleaning up..."
	docker-compose down -v --rmi all
	docker system prune -f


build:
	docker-compose build


install:
	cd order-service && npm install
	cd notification-service && npm install
	cd shared && npm install
	cd tests && npm install

# Development mode (local run)
dev:
	@echo "🔧 Starting development mode..."
	docker-compose -f docker-compose.yml -f docker-compose.dev.yml up

# Health check
health:
	@echo "🏥 Checking system health..."
	curl -f http://localhost:8080/health || echo "Order Service not ready"

# Sample request
sample:
	@echo "📦 Sending sample order..."
	curl -X POST http://localhost:8080/orders \
		-H "Content-Type: application/json" \
		-d '{"itemId":["itemA","itemB","itemC"]}'