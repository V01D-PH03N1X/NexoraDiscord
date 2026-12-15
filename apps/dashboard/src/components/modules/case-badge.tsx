import { t } from '@nexora/shared';
import { Badge } from '@nexora/ui';

const VARIANT: Record<string, 'destructive' | 'warning' | 'success' | 'secondary' | 'default'> = {
  BAN: 'destructive',
  TEMPBAN: 'destructive',
  SOFTBAN: 'destructive',
  KICK: 'warning',
  TIMEOUT: 'warning',
  WARN: 'warning',
  UNBAN: 'success',
  UNTIMEOUT: 'success',
  UNWARN: 'success',
  NOTE: 'secondary',
};

const LABEL: Record<string, string> = {
  BAN: 'Bann',
  TEMPBAN: 'Tempbann',
  SOFTBAN: 'Softban',
  KICK: 'Kick',
  TIMEOUT: 'Timeout',
  UNTIMEOUT: 'Timeout aufgehoben',
  WARN: 'Warnung',
  UNWARN: 'Warnung entfernt',
  UNBAN: 'Entbannt',
  NOTE: 'Notiz',
  PURGE: 'Purge',
  LOCK: 'Gesperrt',
  UNLOCK: 'Entsperrt',
  SLOWMODE: 'Slowmode',
  NICKNAME: 'Nickname',
};

export function CaseTypeBadge({ type }: { type: string }) {
  return <Badge variant={VARIANT[type] ?? 'default'}>{t(LABEL[type] ?? type)}</Badge>;
}
