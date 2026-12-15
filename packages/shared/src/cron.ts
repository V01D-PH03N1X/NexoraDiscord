import { CronExpressionParser } from 'cron-parser';
import { t } from '@nexora/shared';

/** Nächster Ausführungszeitpunkt eines Cron-Ausdrucks in einer Zeitzone. */
export function nextCronRun(expression: string, timezone: string, after: Date = new Date()): Date {
  return CronExpressionParser.parse(expression, { tz: timezone, currentDate: after }).next().toDate();
}

/** Validiert Cron-Ausdrücke und verhindert zu häufige Ausführung (min. 10 Minuten Abstand). */
export function validateCron(expression: string, timezone: string): string | null {
  try {
    const it = CronExpressionParser.parse(expression, { tz: timezone });
    const a = it.next().toDate().getTime();
    const b = it.next().toDate().getTime();
    if (b - a < 10 * 60_000)
      return t('Geplante Nachrichten dürfen höchstens alle 10 Minuten ausgeführt werden');
    return null;
  } catch {
    return t('Ungültiger Cron-Ausdruck');
  }
}
