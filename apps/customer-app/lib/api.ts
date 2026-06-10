/** Base URLs for the TableFlow API, configured per environment. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000";

// ---- Response envelope ------------------------------------------------------

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface Envelope<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

/** Abort any request that takes longer than this. */
const REQUEST_TIMEOUT_MS = 10_000;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      cache: "no-store",
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError("This is taking longer than usual. Please try again.", 408, "TIMEOUT");
    }
    throw new ApiError("Network error — please check your connection.", 0, "NETWORK");
  } finally {
    clearTimeout(timer);
  }

  let body: Envelope<T> | null = null;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    /* non-JSON response */
  }
  if (!res.ok || !body?.success) {
    throw new ApiError(
      body?.error ?? `Request failed (${res.status})`,
      res.status,
      body?.code,
    );
  }
  return body.data as T;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

// ---- Types ------------------------------------------------------------------

export type Availability =
  | "available"
  | "out_of_stock"
  | "limited"
  | "scheduled_off"
  | "hidden";

export interface ResolveData {
  table: { id: string; tableNumber: string };
  outlet: { id: string; name: string };
  restaurant: { name: string; slug: string; logoUrl: string | null };
  occupied: boolean;
}

export interface StartSessionData {
  sessionId: string;
  sessionToken: string;
  tableNumber: string;
  outletId: string;
  outletName: string;
}

export interface MenuItemView {
  id: string;
  name: string;
  description: string | null;
  price: number;
  image_url: string | null;
  is_veg: boolean | null;
  availability: Availability;
  quantity_remaining: number | null;
}

export interface MenuCategoryView {
  id: string;
  name: string;
  display_order: number;
  items: MenuItemView[];
}

export interface MenuData {
  categories: MenuCategoryView[];
}

export interface OrderItemView {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  notes: string | null;
  status: string;
}

export interface OrderView {
  id: string;
  round: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemView[];
}

// ---- Endpoints --------------------------------------------------------------

export const resolveTable = (token: string) =>
  request<ResolveData>(`/api/tables/resolve?token=${encodeURIComponent(token)}`);

export const startSession = (payload: {
  tableToken: string;
  name: string;
  phone: string;
  email: string;
  partySize: number;
}) =>
  request<StartSessionData>(`/api/sessions/start`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchMenu = (outletId: string) =>
  request<MenuData>(`/api/outlets/${outletId}/menu`);

export const placeOrder = (
  sessionId: string,
  token: string,
  items: Array<{ menuItemId: string; quantity: number; notes?: string }>,
) =>
  request<{ orderId: string; status: string }>(`/api/sessions/${sessionId}/orders`, {
    method: "POST",
    headers: auth(token),
    body: JSON.stringify({ items }),
  });

export const fetchOrders = (sessionId: string, token: string) =>
  request<{ orders: OrderView[] }>(`/api/sessions/${sessionId}/orders`, {
    headers: auth(token),
  });

export const requestBill = (sessionId: string, token: string) =>
  request<{ sessionId: string; status: string }>(
    `/api/sessions/${sessionId}/request-bill`,
    { method: "POST", headers: auth(token) },
  );
