import type { AutomodAction, AutomodConditions } from '../schemas/entities.js';
import {
  capsPercent,
  combiningRatio,
  countEmojis,
  domainMatches,
  extractDomains,
  extractInviteCodes,
  normalizeText,
} from './text.js';
import { t } from '@nexora/shared';

export interface AutomodRuleLike {
  id: string;
  name: string;
  enabled: boolean;
  conditions: AutomodConditions;
  actions: AutomodAction[];
  exemptChannelIds: string[];
  exemptRoleIds: string[];
  onlyChannelIds: string[];
}

export interface HistoryEntry {
  /** Normalisierter Inhalt (Hash oder Text) zum Vergleich auf Duplikate. */
  content: string;
  timestamp: number;
  attachments: number;
}

export interface MessageContext {
  content: string;
  channelId: string;
  parentChannelId?: string | null;
  authorRoleIds: string[];
  userMentionCount: number;
  roleMentionCount: number;
  mentionsEveryone: boolean;
  attachmentCount: number;
  /** Letzte Nachrichten des Autors im Server, inkl. der aktuellen Nachricht, neueste zuletzt. */
  history: HistoryEntry[];
  now: number;
  /** Invite-Codes, die zum eigenen Server gehören. */
  ownInviteCodes?: string[];
  /** Global vom Plattform-Admin gepflegte Liste für den Slur-Filter. */
  slurList?: string[];
}

export interface AutomodViolation {
  ruleId: string;
  ruleName: string;
  reason: string;
  actions: AutomodAction[];
}

export function isExempt(
  rule: Pick<AutomodRuleLike, 'exemptChannelIds' | 'exemptRoleIds' | 'onlyChannelIds'>,
  ctx: Pick<MessageContext, 'channelId' | 'parentChannelId' | 'authorRoleIds'>,
): boolean {
  const channels = [ctx.channelId, ctx.parentChannelId].filter(Boolean) as string[];
  if (rule.onlyChannelIds.length > 0 && !channels.some((c) => rule.onlyChannelIds.includes(c))) return true;
  if (channels.some((c) => rule.exemptChannelIds.includes(c))) return true;
  return ctx.authorRoleIds.some((r) => rule.exemptRoleIds.includes(r));
}

function inWindow(history: HistoryEntry[], now: number, windowSeconds: number): HistoryEntry[] {
  const since = now - windowSeconds * 1000;
  return history.filter((h) => h.timestamp >= since);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesWordList(
  content: string,
  words: string[],
  mode: 'contains' | 'word',
  normalize: boolean,
): string | null {
  const text = normalize ? normalizeText(content) : content.toLowerCase();
  const collapsed = normalize ? text.replace(/[\s._\-*]+/g, '') : text;
  for (const raw of words) {
    const w = normalize ? normalizeText(raw) : raw.toLowerCase();
    if (!w) continue;
    if (mode === 'contains') {
      if (text.includes(w) || (normalize && collapsed.includes(w.replace(/\s+/g, '')))) return raw;
    } else if (new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegex(w)}($|[^\\p{L}\\p{N}])`, 'u').test(text)) {
      return raw;
    }
  }
  return null;
}

/** Regex mit Längenbegrenzung des Inputs, um katastrophales Backtracking einzudämmen. */
function safeRegexTest(pattern: string, flags: string, content: string): boolean {
  try {
    return new RegExp(pattern, flags.replace(/[^imsu]/g, '')).test(content.slice(0, 2000));
  } catch {
    return false;
  }
}

/** Erkennt offensichtlich gefährliche Regex-Muster (verschachtelte Quantoren). */
export function isRegexSafe(pattern: string): boolean {
  if (pattern.length > 300) return false;
  if (/\([^)]*[+*][^)]*\)[+*{]/.test(pattern)) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

/** Prüft eine einzelne Regel. Liefert einen Grund oder null. */
export function checkRule(cond: AutomodConditions, ctx: MessageContext): string | null {
  switch (cond.type) {
    case 'spam': {
      const n = inWindow(ctx.history, ctx.now, cond.windowSeconds).length;
      return n > cond.maxCount
        ? t('{n} Nachrichten in {windowSeconds}s', { n, windowSeconds: cond.windowSeconds })
        : null;
    }
    case 'duplicates': {
      const current = ctx.history.at(-1);
      if (!current || !current.content) return null;
      const n = inWindow(ctx.history, ctx.now, cond.windowSeconds).filter(
        (h) => h.content === current.content,
      ).length;
      return n > cond.maxCount ? t('{n} identische Nachrichten', { n }) : null;
    }
    case 'mentionSpam': {
      const n = ctx.userMentionCount + ctx.roleMentionCount;
      return n > cond.maxMentions ? t('{n} Erwähnungen', { n }) : null;
    }
    case 'massMention':
      return ctx.mentionsEveryone || /@(everyone|here)\b/.test(ctx.content) ? '@everyone/@here' : null;
    case 'invites': {
      const codes = extractInviteCodes(ctx.content);
      const foreign = codes.filter(
        (c) =>
          !cond.allowedInviteCodes.includes(c) && !(cond.allowOwnGuild && ctx.ownInviteCodes?.includes(c)),
      );
      return foreign.length > 0 ? t('Einladungslink ({v})', { v: foreign[0] }) : null;
    }
    case 'links': {
      const domains = extractDomains(ctx.content).filter(
        (d) => !/^discord(app)?\.(com|gg)$/.test(d) || cond.mode === 'blockAll',
      );
      if (domains.length === 0) return null;
      if (cond.mode === 'blockAll') return t('Link ({v})', { v: domains[0] });
      if (cond.mode === 'whitelist') {
        const bad = domains.find((d) => !cond.domains.some((p) => domainMatches(d, p)));
        return bad ? t('Nicht erlaubter Link ({bad})', { bad }) : null;
      }
      const bad = domains.find((d) => cond.domains.some((p) => domainMatches(d, p)));
      return bad ? t('Gesperrter Link ({bad})', { bad }) : null;
    }
    case 'badWords': {
      const hit = matchesWordList(ctx.content, cond.words, cond.matchMode, cond.normalize);
      return hit ? t('Unerlaubtes Wort') : null;
    }
    case 'slurs': {
      if (!ctx.slurList || ctx.slurList.length === 0) return null;
      return matchesWordList(ctx.content, ctx.slurList, 'contains', cond.normalize)
        ? t('Beleidigender Ausdruck')
        : null;
    }
    case 'attachmentSpam': {
      const n = inWindow(ctx.history, ctx.now, cond.windowSeconds).reduce((sum, h) => sum + h.attachments, 0);
      return n > cond.maxCount
        ? t('{n} Anhänge in {windowSeconds}s', { n, windowSeconds: cond.windowSeconds })
        : null;
    }
    case 'emojiSpam': {
      const n = countEmojis(ctx.content);
      return n > cond.maxEmojis ? `${n} Emojis` : null;
    }
    case 'caps': {
      const { letters, percent } = capsPercent(ctx.content);
      return letters >= cond.minLength && percent > cond.maxPercent
        ? t('{percent}% Großbuchstaben', { percent })
        : null;
    }
    case 'zalgo':
      return combiningRatio(ctx.content) > cond.maxCombiningRatio ? 'Zalgo-Text' : null;
    case 'newlines': {
      const lines = ctx.content.split('\n').length;
      return lines > cond.maxLines ? `${lines} Zeilen` : null;
    }
    case 'regex': {
      const hit = cond.patterns.find((p) => safeRegexTest(p, cond.flags, ctx.content));
      return hit ? 'Regex-Filter' : null;
    }
  }
}

/** Wertet alle aktiven Regeln aus und liefert die erste Verletzung (Regeln sind nach Priorität sortiert). */
export function evaluateAutomod(rules: AutomodRuleLike[], ctx: MessageContext): AutomodViolation | null {
  for (const rule of rules) {
    if (!rule.enabled || isExempt(rule, ctx)) continue;
    const reason = checkRule(rule.conditions, ctx);
    if (reason) return { ruleId: rule.id, ruleName: rule.name, reason, actions: rule.actions };
  }
  return null;
}

export interface EscalationStep {
  violations: number;
  windowMinutes: number;
  action: 'timeout' | 'kick' | 'ban' | 'tempban';
  durationSeconds?: number;
}

/** Wählt die strengste erfüllte Eskalationsstufe anhand der Verstoß-Zeitstempel. */
export function pickEscalation(
  steps: EscalationStep[],
  violationTimestamps: number[],
  now: number,
): EscalationStep | null {
  let chosen: EscalationStep | null = null;
  for (const step of [...steps].sort((a, b) => a.violations - b.violations)) {
    const since = now - step.windowMinutes * 60_000;
    const n = violationTimestamps.filter((item) => item >= since).length;
    if (n >= step.violations) chosen = step;
  }
  return chosen;
}

/** Raid-Erkennung: Anzahl Beitritte im Fenster. */
export function isRaid(
  joinTimestamps: number[],
  now: number,
  threshold: number,
  windowSeconds: number,
): boolean {
  const since = now - windowSeconds * 1000;
  return joinTimestamps.filter((item) => item >= since).length >= threshold;
}

export function accountAgeDays(createdAt: Date, now = new Date()): number {
  return (now.getTime() - createdAt.getTime()) / 86_400_000;
}
