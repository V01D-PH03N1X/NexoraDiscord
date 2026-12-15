'use client';
import type { DashboardEvent } from '@nexora/shared';
import { useEffect, useRef } from 'react';

/**
 * Basis-URL für den Live-WebSocket.
 * Produktion: gleicher Host unter /api (Reverse Proxy leitet WebSockets weiter).
 * Entwicklung: Next-Rewrites leiten keine WebSockets weiter – daher direkt zur API (Port 4000).
 * Das Session-Cookie gilt für „localhost“ unabhängig vom Port und wird mitgesendet.
 * Überschreibbar mit NEXT_PUBLIC_LIVE_URL (z. B. ws://localhost:4000).
 */
export function liveBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_LIVE_URL;
  if (explicit) return explicit.replace(/\/$/, '');
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  if (process.env.NODE_ENV === 'development') return `${proto}://${location.hostname}:4000`;
  return `${proto}://${location.host}/api`;
}

/** Abonniert Live-Ereignisse eines Servers per WebSocket mit automatischem Reconnect. */
export function useLiveEvents(guildId: string | null, onEvent: (ev: DashboardEvent) => void) {
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    if (!guildId) return;
    let ws: WebSocket | null = null;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const connect = () => {
      ws = new WebSocket(`${liveBaseUrl()}/live/${guildId}`);
      ws.onopen = () => (retry = 0);
      ws.onmessage = (m) => {
        try {
          handler.current(JSON.parse(String(m.data)) as DashboardEvent);
        } catch {
          /* ungültige Nachricht ignorieren */
        }
      };
      ws.onclose = (e) => {
        if (closed || e.code === 4401) return;
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** retry++));
      };
    };
    connect();
    return () => {
      closed = true;
      clearTimeout(timer);
      ws?.close();
    };
  }, [guildId]);
}
