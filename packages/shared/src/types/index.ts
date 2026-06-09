/**
 * Shared domain types for TableFlow.
 *
 * Scaffold-level definitions only. These are intentionally minimal placeholders
 * to be expanded once feature work begins.
 */

export type ID = string;

/** A restaurant tenant on the platform. */
export interface Restaurant {
  id: ID;
  slug: string;
  name: string;
  createdAt: string;
}

/** A physical table within a restaurant; QR codes resolve to one of these. */
export interface Table {
  id: ID;
  restaurantId: ID;
  number: number;
  label?: string;
}

/** A menu category grouping items. */
export interface MenuCategory {
  id: ID;
  restaurantId: ID;
  name: string;
  sortOrder: number;
}

/** A single orderable menu item. */
export interface MenuItem {
  id: ID;
  restaurantId: ID;
  categoryId: ID;
  name: string;
  description?: string;
  priceCents: number;
  available: boolean;
}

/** A dining session opened when a customer scans a table QR. */
export interface Session {
  id: ID;
  restaurantId: ID;
  tableId: ID;
  status: SessionStatus;
  openedAt: string;
  closedAt?: string;
}

/** A single round of ordering within a session. */
export interface OrderRound {
  id: ID;
  sessionId: ID;
  status: OrderStatus;
  placedAt: string;
}

export interface OrderItem {
  id: ID;
  orderRoundId: ID;
  menuItemId: ID;
  quantity: number;
  notes?: string;
}

export type SessionStatus = "ACTIVE" | "BILLED" | "CLOSED";

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "SERVED"
  | "CANCELLED";

export type StaffRole = "OWNER" | "MANAGER" | "WAITER" | "KITCHEN";

/** A generic, serializable API response envelope. */
export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}
