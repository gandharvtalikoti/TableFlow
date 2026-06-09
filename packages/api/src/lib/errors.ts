/**
 * Typed application errors.
 *
 * Throw an `AppError` anywhere in a route/handler; the global error handler
 * (see `app.ts`) maps it to the standard failure response:
 *   { success: false, error: string, code: ErrorCode }
 */

export type ErrorCode =
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "VALIDATION"
  | "CONFLICT"
  | "ITEM_UNAVAILABLE";

/** HTTP status for each error code. */
const STATUS_BY_CODE: Record<ErrorCode, number> = {
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  VALIDATION: 400,
  CONFLICT: 409,
  ITEM_UNAVAILABLE: 409,
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = STATUS_BY_CODE[code];
    // Restore prototype chain (TS target/transpile safety).
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static notFound(message = "Resource not found"): AppError {
    return new AppError("NOT_FOUND", message);
  }

  static unauthorized(message = "Unauthorized"): AppError {
    return new AppError("UNAUTHORIZED", message);
  }

  static validation(message = "Validation failed"): AppError {
    return new AppError("VALIDATION", message);
  }

  static conflict(message = "Conflict"): AppError {
    return new AppError("CONFLICT", message);
  }

  static itemUnavailable(message = "Item is unavailable"): AppError {
    return new AppError("ITEM_UNAVAILABLE", message);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}
