/**
 * API types.
 *
 * Re-exports all shared domain types from `@tableflow/shared` and adds
 * API-server-specific types (auth payloads, response envelopes).
 */
export * from "@tableflow/shared";

/** JWT payload carried by authenticated requests. */
export interface JwtUser {
  /** Staff/user id (JWT subject). */
  sub: string;
  tenantId: string;
  outletId?: string;
  role: "owner" | "manager" | "waiter" | "kitchen";
}

/** Standard success envelope. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

/** Standard failure envelope. */
export interface ApiFailure {
  success: false;
  error: string;
  code?: string;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/** Helper to build a success response body. */
export function ok<T>(data: T): ApiSuccess<T> {
  return { success: true, data };
}

// Teach @fastify/jwt about our payload shape (request.user / request.jwtVerify()).
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtUser;
    user: JwtUser;
  }
}
