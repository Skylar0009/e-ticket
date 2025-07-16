#!/bin/bash

# Docker development script for E-Challan Assistant

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if .env file exists
if [ ! -f .env ]; then
    print_warning ".env file not found. Creating from .env.example..."
    cp .env.example .env
    print_warning "Please update the .env file with your actual values before running the application."
fi

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    print_error "Docker is not running. Please start Docker and try again."
    exit 1
fi

# Function to build and run development environment
dev_up() {
    print_status "Starting development environment..."
    docker-compose -f docker-compose.dev.yml up --build -d
    print_status "Development environment started successfully!"
    print_status "Application: http://localhost:5000"
    print_status "Database: localhost:5432"
    print_status "Redis: localhost:6379"
    print_status "API Documentation: http://localhost:5000/docs"
}

# Function to stop development environment
dev_down() {
    print_status "Stopping development environment..."
    docker-compose -f docker-compose.dev.yml down
    print_status "Development environment stopped."
}

# Function to view logs
dev_logs() {
    docker-compose -f docker-compose.dev.yml logs -f
}

# Function to run database migrations
db_migrate() {
    print_status "Running database migrations..."
    docker-compose -f docker-compose.dev.yml exec app npm run db:push
    print_status "Database migrations completed."
}

# Function to clean up
cleanup() {
    print_status "Cleaning up Docker resources..."
    docker-compose -f docker-compose.dev.yml down -v
    docker system prune -f
    print_status "Cleanup completed."
}

# Main script logic
case "$1" in
    up)
        dev_up
        ;;
    down)
        dev_down
        ;;
    logs)
        dev_logs
        ;;
    restart)
        dev_down
        dev_up
        ;;
    migrate)
        db_migrate
        ;;
    clean)
        cleanup
        ;;
    *)
        echo "Usage: $0 {up|down|logs|restart|migrate|clean}"
        echo ""
        echo "Commands:"
        echo "  up       - Start development environment"
        echo "  down     - Stop development environment"
        echo "  logs     - View application logs"
        echo "  restart  - Restart development environment"
        echo "  migrate  - Run database migrations"
        echo "  clean    - Clean up Docker resources"
        exit 1
        ;;
esac