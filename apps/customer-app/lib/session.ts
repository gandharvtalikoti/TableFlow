/**
 * Per-table session + cart persistence in `sessionStorage`.
 * Keys are scoped by table token so multiple tabs/tables don't collide.
 */

export interface SessionInfo {
  sessionId: string;
  sessionToken: string;
  outletId: string;
  outletName: string;
  restaurantName: string;
  logoUrl: string | null;
  tableNumber: string;
}

/** itemId -> line state */
export type CartState = Record<string, { quantity: number; notes: string }>;

/** An order saved locally because the device was offline at submit time. */
export interface QueuedOrder {
  sessionId: string;
  sessionToken: string;
  items: Array<{ menuItemId: string; quantity: number; notes?: string }>;
  queuedAt: number;
}

const sessionKey = (token: string) => `tf:session:${token}`;
const cartKey = (token: string) => `tf:cart:${token}`;
const billKey = (token: string) => `tf:bill:${token}`;
const queueKey = (token: string) => `tf:queue:${token}`;
const ttiKey = (token: string) => `tf:tti:${token}`;

function read<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full / unavailable */
  }
}

export const loadSession = (token: string): SessionInfo | null =>
  read<SessionInfo>(sessionKey(token));
export const saveSession = (token: string, info: SessionInfo): void =>
  write(sessionKey(token), info);
export const clearSession = (token: string): void => {
  if (typeof window === "undefined") return;
  for (const k of [sessionKey, cartKey, billKey, queueKey, ttiKey]) {
    window.sessionStorage.removeItem(k(token));
  }
};

export const loadCart = (token: string): CartState => read<CartState>(cartKey(token)) ?? {};
export const saveCart = (token: string, cart: CartState): void => write(cartKey(token), cart);

export const loadBillRequested = (token: string): boolean =>
  read<boolean>(billKey(token)) ?? false;
export const saveBillRequested = (token: string, value: boolean): void =>
  write(billKey(token), value);

export const loadQueuedOrder = (token: string): QueuedOrder | null =>
  read<QueuedOrder>(queueKey(token));
export const saveQueuedOrder = (token: string, order: QueuedOrder): void =>
  write(queueKey(token), order);
export const clearQueuedOrder = (token: string): void => {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(queueKey(token));
};

/** Time-to-interactive measurement: mark at check-in submit, read on menu paint. */
export const markCheckinStart = (token: string): void => write(ttiKey(token), Date.now());
export const readCheckinStart = (token: string): number | null => read<number>(ttiKey(token));
export const clearCheckinStart = (token: string): void => {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ttiKey(token));
};
