import { pino, type Logger } from 'pino';

export type { Logger };

/** Strukturierter JSON-Logger; in der Entwicklung lesbar formatiert. */
export function createLogger(service: string, level = process.env.LOG_LEVEL ?? 'info'): Logger {
  const pretty = process.env.NODE_ENV !== 'production' && process.env.LOG_PRETTY !== 'false';
  return pino({
    level,
    base: { service },
    redact: {
      paths: [
        '*.token',
        '*.accessToken',
        '*.refreshToken',
        '*.password',
        'req.headers.cookie',
        'req.headers.authorization',
      ],
      censor: '[redacted]',
    },
    ...(pretty
      ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } } }
      : {}),
  });
}
