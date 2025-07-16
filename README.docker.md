# Docker Setup for E-Challan Assistant

This document provides comprehensive instructions for running the E-Challan Assistant using Docker.

## Prerequisites

- Docker Engine 20.10 or higher
- Docker Compose 2.0 or higher
- Git (for cloning the repository)

## Quick Start

### 1. Environment Setup

Copy the example environment file and configure it:

```bash
cp .env.example .env
```

Edit the `.env` file with your actual values:

```bash
nano .env  # or use your preferred editor
```

**Required Configuration:**
- `GEMINI_API_KEY`: Your Google Gemini API key
- `SESSION_SECRET`: A secure random string for session encryption
- `DATABASE_URL`: Will be automatically configured for Docker

### 2. Development Environment

Start the development environment:

```bash
# Using the convenience script
./scripts/docker-dev.sh up

# Or using docker-compose directly
docker-compose -f docker-compose.dev.yml up --build -d
```

The application will be available at:
- **Application**: http://localhost:5000
- **API Documentation**: http://localhost:5000/docs
- **Database**: localhost:5432
- **Redis**: localhost:6379

### 3. Production Environment

Start the production environment:

```bash
# Using the convenience script
./scripts/docker-prod.sh up

# Or using docker-compose directly
docker-compose up --build -d
```

## Services

The Docker setup includes the following services:

### Application (Node.js)
- **Port**: 5000
- **Environment**: Configurable via environment variables
- **Health Check**: `/api/health` endpoint
- **Volumes**: Source code (development only)

### Database (PostgreSQL 16)
- **Port**: 5432
- **Database**: `echallan_db`
- **User**: `echallan_user`
- **Password**: `echallan_password`
- **Volume**: Persistent data storage

### Redis (Cache/Session Store)
- **Port**: 6379
- **Volume**: Persistent data storage

## Available Commands

### Development Scripts

```bash
# Start development environment
./scripts/docker-dev.sh up

# Stop development environment
./scripts/docker-dev.sh down

# View logs
./scripts/docker-dev.sh logs

# Restart services
./scripts/docker-dev.sh restart

# Run database migrations
./scripts/docker-dev.sh migrate

# Clean up Docker resources
./scripts/docker-dev.sh clean
```

### Production Scripts

```bash
# Start production environment
./scripts/docker-prod.sh up

# Stop production environment
./scripts/docker-prod.sh down

# View logs
./scripts/docker-prod.sh logs

# Restart services
./scripts/docker-prod.sh restart

# Run database migrations
./scripts/docker-prod.sh migrate

# Create database backup
./scripts/docker-prod.sh backup

# Restore database from backup
./scripts/docker-prod.sh restore backup_20240101_120000.sql

# Scale application instances
./scripts/docker-prod.sh scale 3

# Clean up Docker resources
./scripts/docker-prod.sh clean
```

## Environment Variables

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `GEMINI_API_KEY` | Google Gemini API key | `AIzaSyB1234567890abcdefghijklmnopqrstuvwxyz` |
| `SESSION_SECRET` | Session encryption secret | `Kj8n7m6b5v4c3x2z1a9s8d7f6g5h4j3k2l1` |

### Optional Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `5000` | Application port |
| `NODE_ENV` | `development` | Environment mode |
| `DB_POOL_MIN` | `2` | Min database connections |
| `DB_POOL_MAX` | `10` | Max database connections |
| `LOG_LEVEL` | `info` | Logging level |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window |
| `RATE_LIMIT_MAX_REQUESTS` | `100` | Max requests per window |

## Health Checks

The application includes health checks for all services:

### Application Health Check
```bash
curl http://localhost:5000/api/health
```

Response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "uptime": 3600,
  "environment": "development"
}
```

### Database Health Check
```bash
docker-compose exec db pg_isready -U echallan_user -d echallan_db
```

### Redis Health Check
```bash
docker-compose exec redis redis-cli ping
```

## Data Persistence

### Database Data
- **Volume**: `postgres_data`
- **Path**: `/var/lib/postgresql/data`
- **Backup**: Use `docker-prod.sh backup` command

### Redis Data
- **Volume**: `redis_data`
- **Path**: `/data`

### Application Data
- **Volume**: `./server/prompt.json` (mounted file)
- **Purpose**: System prompt configuration

## Networking

All services run on a custom Docker network (`echallan-network`) with the following internal communication:

- **Application**: `app:5000`
- **Database**: `db:5432`
- **Redis**: `redis:6379`

## Troubleshooting

### Common Issues

1. **Port already in use**
   ```bash
   # Stop conflicting services
   sudo lsof -i :5000
   sudo kill -9 <PID>
   ```

2. **Database connection failed**
   ```bash
   # Check database logs
   docker-compose logs db
   
   # Verify database is running
   docker-compose ps
   ```

3. **Application not starting**
   ```bash
   # Check application logs
   docker-compose logs app
   
   # Verify environment variables
   docker-compose exec app env | grep -E "(DATABASE_URL|GEMINI_API_KEY)"
   ```

4. **Permission issues**
   ```bash
   # Fix script permissions
   chmod +x scripts/*.sh
   ```

### Logs and Debugging

```bash
# View all logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f app
docker-compose logs -f db
docker-compose logs -f redis

# Execute commands in containers
docker-compose exec app bash
docker-compose exec db psql -U echallan_user echallan_db
docker-compose exec redis redis-cli
```

### Database Management

```bash
# Connect to database
docker-compose exec db psql -U echallan_user echallan_db

# Run migrations
docker-compose exec app npm run db:push

# Create backup
docker-compose exec db pg_dump -U echallan_user echallan_db > backup.sql

# Restore from backup
docker-compose exec -T db psql -U echallan_user echallan_db < backup.sql
```

## Security Considerations

1. **Environment Variables**: Never commit `.env` files to version control
2. **Database Passwords**: Use strong, unique passwords in production
3. **API Keys**: Rotate API keys regularly
4. **Network Security**: Use Docker networks for internal communication
5. **User Permissions**: Run containers as non-root users

## Performance Optimization

### Production Optimizations

1. **Multi-stage builds**: Optimize Docker image size
2. **Connection pooling**: Configure database connection limits
3. **Caching**: Use Redis for session and data caching
4. **Scaling**: Use multiple application instances
5. **Monitoring**: Implement health checks and logging

### Resource Limits

Add resource limits to `docker-compose.yml`:

```yaml
services:
  app:
    deploy:
      resources:
        limits:
          cpus: '0.5'
          memory: 512M
        reservations:
          cpus: '0.25'
          memory: 256M
```

## Deployment

### Local Development
Use `docker-compose.dev.yml` for development with live reloading and debugging enabled.

### Production Deployment
Use `docker-compose.yml` for production with optimized builds and security hardening.

### CI/CD Integration
```yaml
# Example GitHub Actions workflow
name: Docker Build and Deploy
on:
  push:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build and push Docker image
        run: |
          docker build -t echallan-assistant .
          docker push echallan-assistant
```

## Support

For issues related to Docker setup:

1. Check the logs using the commands above
2. Verify all required environment variables are set
3. Ensure Docker and Docker Compose are properly installed
4. Check port availability and permissions
5. Review the troubleshooting section

For application-specific issues, refer to the main README.md file.