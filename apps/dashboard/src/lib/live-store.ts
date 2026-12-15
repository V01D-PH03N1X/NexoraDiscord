import type { DashboardEvent } from '@nexora/shared';

/** Kleiner Speicher für die zuletzt empfangenen Live-Ereignisse (nur im Browser, nicht persistent). */
type Entry = DashboardEvent & { receivedAt: number };
let events: Entry[] = [];
const listeners = new Set<() => void>();

export const liveStore = {
  push(ev: DashboardEvent) {
    events = [{ ...ev, receivedAt: Date.now() }, ...events].slice(0, 100);
    listeners.forEach((l) => l());
  },
  clear() {
    events = [];
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: () => events,
};
