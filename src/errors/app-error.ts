export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown[] = [],
  ) {
    super(message);
  }
}
export class Validation extends AppError {
  constructor(message = 'Invalid input', details: unknown[] = []) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}
export class Unauthorized extends AppError {
  constructor() {
    super(401, 'UNAUTHORIZED', 'Invalid credentials or token');
  }
}
export class Forbidden extends AppError {
  constructor() {
    super(403, 'FORBIDDEN', 'Access denied');
  }
}
export class NotFound extends AppError {
  constructor() {
    super(404, 'NOT_FOUND', 'Resource not found');
  }
}
export class Conflict extends AppError {
  constructor(message: string, code = 'CONFLICT') {
    super(409, code, message);
  }
}
