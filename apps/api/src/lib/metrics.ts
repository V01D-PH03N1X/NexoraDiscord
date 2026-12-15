import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/**
 * Prometheus-Metriken der API. Werden auf einem eigenen, nur intern erreichbaren Port
 * ausgeliefert (API_METRICS_PORT), nicht über den öffentlichen Reverse Proxy.
 */
export const registry = new Registry();
collectDefaultMetrics({ register: registry, prefix: 'nexora_api_' });

export const httpRequests = new Counter({
  name: 'nexora_api_http_requests_total',
  help: 'HTTP-Anfragen nach Methode, Route und Status',
  labelNames: ['method', 'route', 'status'] as const,
  registers: [registry],
});

export const httpDuration = new Histogram({
  name: 'nexora_api_http_request_duration_seconds',
  help: 'Antwortzeit der API',
  labelNames: ['method', 'route'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const liveSockets = new Gauge({
  name: 'nexora_api_live_websockets',
  help: 'Offene Live-WebSocket-Verbindungen',
  registers: [registry],
});
