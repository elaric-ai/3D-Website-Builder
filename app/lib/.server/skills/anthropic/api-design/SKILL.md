---
name: api-design
description: Design and implement RESTful APIs and backend integrations. Use this skill when building server endpoints, API routes, or integrating with external services.
source: anthropic
---

This skill guides the design and implementation of well-structured APIs and backend integrations.

## API Design Principles

### RESTful Conventions
- Use HTTP methods correctly:
  - GET: Retrieve resources (idempotent, cacheable)
  - POST: Create new resources
  - PUT/PATCH: Update existing resources
  - DELETE: Remove resources

- Structure URLs logically:
  ```
  GET    /api/users          # List all users
  GET    /api/users/:id      # Get specific user
  POST   /api/users          # Create user
  PUT    /api/users/:id      # Update user
  DELETE /api/users/:id      # Delete user
  ```

### Response Format
Return consistent JSON responses:

```javascript
// Success
{
  "success": true,
  "data": { /* resource data */ }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid email format",
    "details": { /* field-specific errors */ }
  }
}
```

### Status Codes
- 200: Success
- 201: Created
- 400: Bad Request (client error)
- 401: Unauthorized
- 403: Forbidden
- 404: Not Found
- 500: Internal Server Error

### Security Best Practices
- Validate all inputs
- Sanitize user data
- Use HTTPS in production
- Implement rate limiting
- Add CORS headers appropriately
- Never expose sensitive data in responses

### Error Handling
```javascript
try {
  const result = await operation();
  return { success: true, data: result };
} catch (error) {
  console.error('Operation failed:', error);
  return { 
    success: false, 
    error: { 
      code: 'OPERATION_FAILED',
      message: error.message 
    } 
  };
}
```

### Documentation
- Document all endpoints
- Provide example requests/responses
- List required parameters
- Specify authentication requirements
