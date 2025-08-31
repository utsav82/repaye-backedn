# JWT Middleware Implementation

## Overview
The gateway now includes proper JWT authentication middleware that validates JWT tokens and protects microservice routes.

## Features

### 1. **JWT Authentication Middleware** (`authenticateJWT`)
- **Location**: `src/middleware/auth.ts`
- **Purpose**: Protects routes that require authentication
- **Behavior**: 
  - Extracts JWT token from `Authorization: Bearer <token>` header
  - Validates token using the shared JWT utilities
  - Injects user information into `req.user`
  - Returns 401 for missing/invalid tokens

### 2. **Optional Authentication Middleware** (`optionalAuth`)
- **Purpose**: For routes that can work with or without authentication
- **Behavior**: 
  - Attempts to authenticate if token is provided
  - Continues without authentication if no token or invalid token
  - Useful for public endpoints that can show additional info for authenticated users

## Protected Routes
The following microservice routes now require valid JWT tokens:

- `/api/expenses/*` - Expense management
- `/api/notifications/*` - User notifications  
- `/api/users/*` - User management
- `/api/balances/*` - Balance tracking

## Public Routes
These routes remain public (no JWT required):

- `/api/auth/*` - Authentication endpoints (login, signup, refresh)
- `/health` - Health check
- `/api/test-auth` - Test endpoint (requires JWT)

## User Information Forwarding
When a request is authenticated, the gateway automatically forwards user information to microservices via headers:

- `user-id`: The authenticated user's ID
- `user-email`: The authenticated user's email

## Usage Examples

### Protected Route Request
```bash
curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
     http://localhost:3000/api/expenses
```

### Test Authentication
```bash
# This will return user information if token is valid
curl -H "Authorization: Bearer <your-jwt-token>" \
     http://localhost:3000/api/test-auth
```

## Error Responses

### Missing Authorization Header
```json
{
  "error": "Authorization header missing",
  "message": "Please provide a valid JWT token in the Authorization header"
}
```

### Invalid Token Format
```json
{
  "error": "Invalid authorization format", 
  "message": "Use format: Authorization: Bearer <token>"
}
```

### Invalid/Expired Token
```json
{
  "error": "Invalid or expired token",
  "message": "Please login again to get a new token"
}
```

## Implementation Details

### TypeScript Support
- Extended Express Request interface to include `req.user`
- Type definitions in `src/types/express.d.ts`
- Full type safety for user information

### Security Features
- Token format validation
- Comprehensive error handling
- IP-based logging for security monitoring
- Graceful error responses with helpful messages

### Performance
- Minimal overhead for token validation
- Efficient header forwarding to microservices
- No database calls during authentication

## Testing
Use the `/api/test-auth` endpoint to verify your JWT tokens are working correctly. This endpoint will return the decoded user information if authentication is successful.
