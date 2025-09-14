FROM node:18-alpine AS base

# Create app directory
WORKDIR /app

# Development stage
FROM base AS development
COPY package*.json ./
RUN npm install
COPY . .
CMD ["npm", "run", "dev"]

# Production stage  
FROM base AS production

# Copy package files
COPY package*.json ./

# Install ALL dependencies first (including devDependencies for building)
RUN npm install

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Remove devDependencies after build
RUN npm prune --production

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001

# Change ownership
RUN chown -R nodejs:nodejs /app/dist

# Switch to non-root user
USER nodejs

# Start the application
CMD ["npm", "start"]