"use client";

import { useEffect, useRef, useState } from "react";
import { WS_URL } from "../lib/api";

export interface SocketHandlers {
  onAvailabilityChange?: (itemId: string, availability: string) => void;
  onOrderStatus?: (orderId: string, status: string) => void;
  onFullRestore?: (payload: Record<string, unknown>) => void;
  /** Called after a reconnect succeeds — use it to re-fetch a fresh snapshot. */
  onReconnect?: () => void;
}

/**
 * Customer WebSocket connection to /ws?type=customer&sessionId=…&token=…
 * Reconnects with exponential backoff (capped at 30s) and invokes `onReconnect`
 * once a re-established connection opens.
 */
export function useSessionSocket(
  sessionId: string | null,
  token: string | null,
  handlers: SocketHandlers,
): { connected: boolean } {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!sessionId || !token) return;

    let closedByUs = false;
    let attempt = 0;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      const url = `${WS_URL}/ws?type=customer&sessionId=${encodeURIComponent(
        sessionId,
      )}&token=${encodeURIComponent(token)}`;
      socket = new WebSocket(url);

      socket.onopen = () => {
        setConnected(true);
        if (attempt > 0) handlersRef.current.onReconnect?.();
        attempt = 0;
      };

      socket.onmessage = (event) => {
        let msg: { type?: string; [k: string]: unknown };
        try {
          msg = JSON.parse(event.data as string);
        } catch {
          return;
        }
        const h = handlersRef.current;
        switch (msg.type) {
          case "AVAILABILITY_CHANGE":
            h.onAvailabilityChange?.(msg.itemId as string, msg.availability as string);
            break;
          case "ORDER_STATUS":
            h.onOrderStatus?.(msg.orderId as string, msg.status as string);
            break;
          case "FULL_RESTORE":
            h.onFullRestore?.(msg);
            break;
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (closedByUs) return;
        const delay = Math.min(30000, 1000 * 2 ** attempt);
        attempt += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      socket.onerror = () => socket?.close();
    };

    connect();

    return () => {
      closedByUs = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [sessionId, token]);

  return { connected };
}
