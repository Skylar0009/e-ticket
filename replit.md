# E-Challan Assistant

## Overview
A JWT-based authenticated E-Challan Assistant application that helps users in Punjab, Pakistan manage their traffic fines and challans. The system provides a secure authentication flow followed by an AI-powered chatbot interface.

## Recent Changes (July 16, 2025)
- ✅ Implemented JWT-based authentication system with CNIC-based login
- ✅ Added user registration and login with password hashing (bcrypt)
- ✅ Created protected routes for chat and admin panel
- ✅ Updated database schema to support CNIC, full name, and phone number
- ✅ Added authentication middleware for API protection
- ✅ Implemented secure token storage and verification
- ✅ Added user information display in chat interface
- ✅ Created logout functionality with token cleanup
- ✅ Enhanced form validation with comprehensive positive/negative case handling
- ✅ Added real-time input formatting and restrictions
- ✅ Implemented detailed error messages and success feedback
- ✅ Added input validation for CNIC format, phone numbers, and names
- ✅ Enhanced password strength requirements with regex validation

## Project Architecture

### Authentication Flow
1. **CNIC Check**: User enters CNIC number (e.g., 3520084929282)
2. **Backend Validation**: `/api/auth/check-cnic` checks if CNIC exists in database
3. **Login/Register Path**: 
   - If CNIC exists: Show password field for login
   - If CNIC doesn't exist: Show registration form (Full Name, Phone, Password, Confirm Password)
4. **JWT Token Generation**: Upon successful authentication, server generates JWT token
5. **Protected Access**: All chat and admin endpoints require valid JWT token

### Database Schema
- **Users Table**: `cnic` (unique), `fullName`, `phoneNumber`, `password` (hashed), `createdAt`
- **Challans Table**: Vehicle-based traffic violation records
- **System Prompts**: AI chatbot configuration

### Security Features
- Password hashing using bcrypt with 12 salt rounds
- JWT tokens with 7-day expiration
- Authorization middleware for protected routes
- Secure token storage in localStorage
- Automatic token verification on app load
- Enhanced form validation with regex patterns
- Real-time input sanitization and formatting
- Comprehensive error handling with detailed messages

### API Endpoints
- `POST /api/auth/check-cnic` - Check if CNIC exists
- `POST /api/auth/login` - Authenticate user with CNIC + password
- `POST /api/auth/register` - Register new user
- `GET /api/auth/verify` - Verify JWT token validity
- `POST /api/chat` - Protected chat endpoint
- `GET/POST /api/prompt` - Protected system prompt management

### Frontend Components
- **AuthContext**: Global authentication state management
- **ProtectedRoute**: Route guard component
- **Login**: Multi-step authentication interface
- **Chat**: Main chatbot interface with user info display
- **AdminPanel**: System configuration with dual authentication

## User Preferences
- Users access the system through CNIC-based authentication
- Clean, professional interface with green color scheme
- Mobile-friendly responsive design
- Secure logout functionality available in header

## Technical Stack
- **Frontend**: React, TypeScript, Tailwind CSS, Wouter (routing)
- **Backend**: Express.js, JWT, bcrypt
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: JWT tokens, bcrypt password hashing
- **UI**: Shadcn/ui components

## Current Status
The JWT authentication system is fully implemented and functional. Users can:
- Register with CNIC, full name, phone number, and password
- Login with CNIC and password
- Access protected chat and admin interfaces
- Logout securely with token cleanup
- Navigate between chat and admin panel

### Enhanced Validation Features
- **CNIC Validation**: Exactly 13 digits, numbers only
- **Name Validation**: 2-50 characters, letters and spaces only
- **Phone Validation**: 10-15 digits, numbers only
- **Password Validation**: 6-50 characters, must contain uppercase, lowercase, and number
- **Real-time Input Formatting**: Automatic character filtering
- **Success/Error Feedback**: Clear user feedback for all actions
- **Comprehensive Error Messages**: Detailed validation errors from both frontend and backend

All endpoints are protected and require valid JWT authentication tokens.