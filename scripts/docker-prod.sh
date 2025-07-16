#!/bin/bash

# Docker production script for E-Challan Assistant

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
    print_error ".env file not found. Please create one with production values."
    exit 1
fi

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    print_error "Docker is not running. Please start Docker and try again."
    exit 1
fi

# Function to build and run production environment
prod_up() {
    print_status "Starting production environment..."
    docker-compose up --build -d
    print_status "Production environment started successfully!"
    print_status "Application: http://localhost:5000"
    print_status "API Documentation: http://localhost:5000/docs"
}

# Function to stop production environment
prod_down() {
    print_status "Stopping production environment..."
    docker-compose down
    print_status "Production environment stopped."
}

# Function to view logs
prod_logs() {
    docker-compose logs -f
}

# Function to run database migrations
db_migrate() {
    print_status "Running database migrations..."
    docker-compose exec app npm run db:push
    print_status "Database migrations completed."
}

# Function to backup database
db_backup() {
    print_status "Creating database backup..."
    timestamp=$(date +%Y%m%d_%H%M%S)
    docker-compose exec db pg_dump -U echallan_user echallan_db > "backup_${timestamp}.sql"
    print_status "Database backup created: backup_${timestamp}.sql"
}

# Function to restore database
db_restore() {
    if [ -z "$2" ]; then
        print_error "Please provide backup file path: $0 restore <backup_file.sql>"
        exit 1
    fi
    
    print_status "Restoring database from $2..."
    docker-compose exec -T db psql -U echallan_user echallan_db < "$2"
    print_status "Database restored successfully."
}

# Function to scale application
scale() {
    if [ -z "$2" ]; then
        print_error "Please provide number of instances: $0 scale <number>"
        exit 1
    fi
    
    print_status "Scaling application to $2 instances..."
    docker-compose up --scale app=$2 -d
    print_status "Application scaled to $2 instances."
}

# Function to clean up
cleanup() {
    print_status "Cleaning up Docker resources..."
    docker-compose down -v
    docker system prune -f
    print_status "Cleanup completed."
}

# Main script logic
case "$1" in
    up)
        prod_up
        ;;
    down)
        prod_down
        ;;
    logs)
        prod_logs
        ;;
    restart)
        prod_down
        prod_up
        ;;
    migrate)
        db_migrate
        ;;
    backup)
        db_backup
        ;;
    restore)
        db_restore $@
        ;;
    scale)
        scale $@
        ;;
    clean)
        cleanup
        ;;
    *)
        echo "Usage: $0 {up|down|logs|restart|migrate|backup|restore|scale|clean}"
        echo ""
        echo "Commands:"
        echo "  up                    - Start production environment"
        echo "  down                  - Stop production environment"
        echo "  logs                  - View application logs"
        echo "  restart               - Restart production environment"
        echo "  migrate               - Run database migrations"
        echo "  backup                - Create database backup"
        echo "  restore <backup_file> - Restore database from backup"
        echo "  scale <number>        - Scale application instances"
        echo "  clean                 - Clean up Docker resources"
        exit 1
        ;;
esac