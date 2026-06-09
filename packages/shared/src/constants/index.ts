/**
 * Shared constants for TableFlow.
 */

/** Brand color (Tailwind orange-500). */
export const BRAND_COLOR = "#f97316" as const;

/** Default service ports for local development. */
export const PORTS = {
  customerApp: 3000,
  managerApp: 3001,
  adminPanel: 3002,
  api: 4000,
  postgres: 5432,
  redis: 6379,
} as const;

/**
 * WebSocket / event channel names exchanged between the API server and apps.
 * Rooms follow `restaurant:{restaurantId}:{role}` and `table:{restaurantId}:{tableId}`.
 */
export const SOCKET_EVENTS = {
  ORDER_PLACED: "order:round:placed",
  ORDER_CONFIRMED: "order:round:confirmed",
  ORDER_READY: "order:round:ready",
} as const;

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

/** Room name helpers. */
export const rooms = {
  restaurant: (restaurantId: string, role: string) =>
    `restaurant:${restaurantId}:${role}`,
  table: (restaurantId: string, tableId: string) =>
    `table:${restaurantId}:${tableId}`,
} as const;
