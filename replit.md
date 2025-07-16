# Replit.md

## Overview

E-Challan Assistant is a mobile-first web application for Pakistan's traffic system, built with React frontend and Express.js backend. The app serves as an AI-powered chatbot that helps drivers inquire about their traffic e-challans (electronic traffic violation tickets). It features Google Gemini AI integration for intelligent responses, admin panel for system management, and mock data simulation for Pakistan's traffic system.

## System Architecture

### Frontend Architecture
- **React 18** with TypeScript for the user interface
- **Vite** as the build tool and development server
- **shadcn/ui** component library built on Radix UI primitives
- **Tailwind CSS** for styling with custom CSS variables
- **TanStack Query** (React Query) for server state management
- **Wouter** for client-side routing
- **React Hook Form** with Zod validation for form handling

### Backend Architecture
- **Express.js** with TypeScript for the REST API
- **Node.js 20** runtime environment
- **ESM modules** (ES6 imports/exports)
- RESTful API design with `/api` prefix for all endpoints
- Custom middleware for request logging and error handling

### Database Layer
- **Drizzle ORM** for database operations and schema management
- **PostgreSQL 16** as the primary database (configured via Neon serverless)
- Database migrations handled through Drizzle Kit
- Type-safe database operations with Drizzle and Zod schemas

## Key Components

### Storage Interface
The application uses an abstraction layer for data operations:
- `IStorage` interface defines CRUD operations
- `MemStorage` class provides in-memory implementation for development
- Database operations are centralized through the storage interface
- Schema validation using Drizzle-Zod integration

### Authentication & User Management
- User schema with username/password fields
- Type-safe user operations through the storage interface
- Prepared for session management with connect-pg-simple

### UI Components
- Comprehensive shadcn/ui component library
- Custom styled components with Tailwind CSS
- Responsive design with mobile-first approach
- Accessible components using Radix UI primitives

## Data Flow

1. **Client Requests**: React frontend makes HTTP requests to Express backend
2. **API Layer**: Express routes handle requests and delegate to storage interface
3. **Storage Layer**: Storage implementation performs database operations
4. **Response**: Data flows back through the layers to the client
5. **State Management**: TanStack Query manages server state and caching

## External Dependencies

### Database
- **Neon Database**: Serverless PostgreSQL provider
- Connection configured via `DATABASE_URL` environment variable
- Drizzle ORM for database operations and migrations

### UI & Styling
- **Radix UI**: Accessible component primitives
- **Tailwind CSS**: Utility-first CSS framework
- **Lucide React**: Icon library
- **class-variance-authority**: Component variant styling

### Development Tools
- **Vite**: Fast build tool with HMR
- **TypeScript**: Type safety and development experience
- **ESBuild**: Production bundling for server code

## Deployment Strategy

### Development
- Vite dev server serves the frontend with HMR
- Express server runs concurrently for API requests
- PostgreSQL database provisioned through Replit modules

### Production
- Frontend built with Vite and served as static files
- Express server bundled with ESBuild
- Deployed to Replit's autoscale infrastructure
- Environment variables managed through Replit secrets

### Configuration
- Port 5000 for the application server
- Database URL required for operation
- Build process: `npm run build`
- Start command: `npm run start`

## Changelog

- July 16, 2025: Migrated System Prompt Storage to Database
  - Added system_prompts table to PostgreSQL database schema
  - Updated IStorage interface to include system prompt operations
  - Created DatabaseStorage class with database persistence for prompts
  - Replaced file-based prompt storage with database operations
  - Updated API routes to use storage interface instead of file system
  - Enabled persistent prompt storage that survives code deployments
- July 7, 2025: Added Complete Docker Configuration
  - Created comprehensive Docker setup with multi-environment support
  - Added production and development Docker Compose configurations
  - Implemented health checks for all services (app, database, Redis)
  - Created automated deployment scripts for easy Docker management
  - Added .env file with all required secrets and configuration variables
  - Implemented PostgreSQL and Redis services with persistent data volumes
  - Added database initialization and backup/restore capabilities
  - Created detailed Docker documentation with troubleshooting guide
- July 7, 2025: Successful Migration from Replit Agent to Replit Environment
  - Completed full migration with PostgreSQL database integration
  - Successfully imported 162+ authentic Pakistani traffic violation records
  - Verified all core functionalities: chat interface, admin panel, database operations
  - Confirmed proper client/server separation and security practices
  - Application running cleanly on Replit infrastructure
- June 24, 2025: PostgreSQL Database Migration and Integration
  - Migrated all challan data from CSV to PostgreSQL database
  - Created comprehensive challans table with proper schema and constraints
  - Implemented database routes for CRUD operations and statistics
  - Added real-time challan lookup functionality using PostgreSQL
  - Updated backend to use Drizzle ORM with PostgreSQL instead of Replit Database
  - Created database management API endpoints for admin operations
  - Verified 245+ authentic Pakistan traffic violation records successfully imported
- January 24, 2025: Transformed project into E-Challan Assistant mobile app
  - Created mobile-first chat interface with React
  - Implemented backend API routes for chat and prompt management  
  - Set up Gemini AI integration for intelligent responses
  - Created admin panel for system prompt management
  - Added mock challan data simulation for Pakistan traffic system
  - Configured persistent file-based prompt storage
- June 24, 2025: Initial project setup

## User Preferences

Preferred communication style: Simple, everyday language.