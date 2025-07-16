# Environment Setup Guide

This document explains how to configure the environment variables for the E-Challan Assistant application.

## Quick Setup

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Edit the `.env` file with your actual values:
   ```bash
   nano .env  # or use your preferred editor
   ```

## Required Environment Variables

### Database Configuration

**DATABASE_URL** (Required)
- PostgreSQL connection string
- Format: `postgresql://username:password@host:port/database`
- Example: `postgresql://admin:mypassword@localhost:5432/echallan_db`

### AI Service Configuration

**GEMINI_API_KEY** (Required for AI features)
- Google Gemini API key for AI-powered chat responses
- Get your key from: [Google AI Studio](https://aistudio.google.com/app/apikey)
- Example: `AIzaSyB1234567890abcdefghijklmnopqrstuvwxyz`

### Server Configuration

**PORT** (Optional, default: 5000)
- Port number for the application server
- Example: `5000`

**NODE_ENV** (Optional, default: development)
- Application environment mode
- Values: `development`, `production`, `test`

## Optional Environment Variables

### Security

**SESSION_SECRET** (Recommended)
- Secret key for session encryption
- Generate with: `openssl rand -base64 32`
- Example: `Kj8n7m6b5v4c3x2z1a9s8d7f6g5h4j3k2l1`

**CORS_ORIGINS** (Optional)
- Comma-separated list of allowed CORS origins
- Example: `http://localhost:3000,https://mydomain.com`

### Database Pool Settings

**DB_POOL_MIN** (Optional, default: 2)
- Minimum number of database connections in pool

**DB_POOL_MAX** (Optional, default: 10)
- Maximum number of database connections in pool

### Rate Limiting

**RATE_LIMIT_WINDOW_MS** (Optional, default: 900000)
- Rate limiting window in milliseconds (15 minutes)

**RATE_LIMIT_MAX_REQUESTS** (Optional, default: 100)
- Maximum requests per window per IP

### Logging

**LOG_LEVEL** (Optional, default: info)
- Application log level
- Values: `error`, `warn`, `info`, `debug`

## Getting API Keys

### Google Gemini API Key

1. Visit [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the generated API key
5. Add it to your `.env` file as `GEMINI_API_KEY`

### Database Setup

#### Using Neon (Recommended for Replit)

1. Visit [Neon Database](https://neon.tech)
2. Create a new project
3. Copy the connection string
4. Add it to your `.env` file as `DATABASE_URL`

#### Using Local PostgreSQL

1. Install PostgreSQL on your system
2. Create a database: `createdb echallan_db`
3. Create a user with password
4. Use format: `postgresql://username:password@localhost:5432/echallan_db`

## Verification

After setting up your environment variables, verify the configuration:

```bash
# Check if the application starts successfully
npm run dev

# Test database connection
npm run db:push

# View API documentation
# Visit: http://localhost:5000/docs
```

## Security Best Practices

1. **Never commit `.env` files** - They're included in `.gitignore`
2. **Use strong, random secrets** - Generate with secure tools
3. **Rotate API keys regularly** - Update them periodically
4. **Use environment-specific files** - Different values for dev/prod
5. **Limit database permissions** - Use least-privilege principle

## Troubleshooting

### Database Connection Issues

- **Error: "endpoint is disabled"** - Check if your Neon database is active
- **Connection timeout** - Verify host and port are correct
- **Authentication failed** - Check username and password

### API Key Issues

- **AI responses not working** - Verify `GEMINI_API_KEY` is set correctly
- **"Invalid API key"** - Generate a new key from Google AI Studio
- **Rate limiting** - Check if you've exceeded API quotas

### Common Problems

1. **Port already in use**: Change `PORT` in `.env`
2. **Missing environment variables**: Check required variables are set
3. **SSL/TLS issues**: Use correct database connection string format

## Production Deployment

For production deployment on Replit:

1. Set environment variables in Replit Secrets
2. Use production database URLs
3. Set `NODE_ENV=production`
4. Enable SSL for database connections
5. Use strong session secrets

## Support

If you encounter issues:

1. Check the application logs
2. Verify all required environment variables are set
3. Test database connectivity
4. Ensure API keys are valid and have sufficient quotas