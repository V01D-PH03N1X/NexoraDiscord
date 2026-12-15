'use client';
import type { DashboardEvent } from '@nexora/shared';
import { useEffect, useRef } from 'react';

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
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/api/live/${guildId}`);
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
