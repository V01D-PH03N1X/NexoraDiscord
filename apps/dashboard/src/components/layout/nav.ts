import type { ModuleKey, PlanTier } from '@nexora/shared';
import {
  Archive,
  Bell,
  BookOpen,
  Brain,
  Cake,
  Camera,
  ChartLine,
  ChartNoAxesColumn,
  Gamepad2,
  MessageCircleQuestion,
  CalendarClock,
  ClipboardList,
  Crown,
  Eraser,
  Gavel,
  Gift,
  Hash,
  ListOrdered,
  Import,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MessageSquareQuote,
  MessagesSquare,
  Mic,
  Pin,
  Rss,
  ScrollText,
  Settings,
  ShieldAlert,
  Smile,
  Sparkles,
  Star,
  Tags,
  TerminalSquare,
  TrendingUp,
  type LucideIcon,
  UserPlus,
  Wand2,
  Zap,
} from 'lucide-react';

export interface NavItem {
  slug: string;
  label: string;
  icon: LucideIcon;
  module?: ModuleKey;
  requiredTier?: PlanTier;
}

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Allgemein',
    items: [
      { slug: '', label: 'Übersicht', icon: LayoutDashboard },
      { slug: 'insights', label: 'Server-Statistiken', icon: ChartLine },
      { slug: 'setup', label: 'Einrichtungsassistent', icon: Wand2 },
      { slug: 'settings', label: 'Einstellungen', icon: Settings, module: 'general' },
      { slug: 'commands', label: 'Befehle & Rechte', icon: TerminalSquare },
      { slug: 'import', label: 'Umzug von Carl-bot', icon: Import },
      { slug: 'branding', label: 'Bot-Branding', icon: Sparkles, requiredTier: 'PREMIUM_PLUS' },
    ],
  },
  {
    section: 'Moderation',
    items: [
      { slug: 'moderation', label: 'Moderation', icon: Gavel, module: 'moderation' },
      { slug: 'cases', label: 'Fälle', icon: ClipboardList, module: 'moderation' },
      { slug: 'automod', label: 'Automod', icon: ShieldAlert, module: 'automod' },
      { slug: 'auto-purge', label: 'AutoPurge', icon: Eraser, module: 'autoPurge', requiredTier: 'PREMIUM' },
    ],
  },
  {
    section: 'Rollen',
    items: [
      { slug: 'reaction-roles', label: 'Reaction Roles', icon: Smile, module: 'reactionRoles' },
      { slug: 'autoroles', label: 'Autorollen', icon: UserPlus, module: 'autoroles' },
    ],
  },
  {
    section: 'Community',
    items: [
      { slug: 'welcome', label: 'Welcome & Farewell', icon: MessagesSquare, module: 'welcome' },
      { slug: 'levels', label: 'Levels & XP', icon: TrendingUp, module: 'levels' },
      { slug: 'suggestions', label: 'Suggestions', icon: MessageSquareQuote, module: 'suggestions' },
      { slug: 'tickets', label: 'Tickets', icon: LifeBuoy, module: 'tickets' },
      { slug: 'starboard', label: 'Starboard', icon: Star, module: 'starboard' },
      { slug: 'sticky', label: 'Sticky Messages', icon: Pin, module: 'sticky' },
      { slug: 'temp-channels', label: 'Temp Voice', icon: Mic, module: 'tempChannels' },
      { slug: 'cam-only', label: 'CamOnly-Kanäle', icon: Camera, module: 'camOnly' },
      { slug: 'birthdays', label: 'Geburtstage', icon: Cake, module: 'birthdays' },
      { slug: 'giveaways', label: 'Gewinnspiele', icon: Gift, module: 'giveaways' },
      { slug: 'counting', label: 'Zählkanal', icon: ListOrdered, module: 'counting' },
      { slug: 'quiz', label: 'Quiz', icon: Brain, module: 'quiz' },
      { slug: 'lfg', label: 'Mitspielersuche', icon: Gamepad2, module: 'lfg' },
      { slug: 'qotd', label: 'Frage des Tages', icon: MessageCircleQuestion, module: 'qotd' },
      { slug: 'stat-channels', label: 'Statistik-Kanäle', icon: ChartNoAxesColumn, module: 'statChannels' },
      { slug: 'fun', label: 'Fun', icon: Sparkles, module: 'fun' },
    ],
  },
  {
    section: 'Automatisierung',
    items: [
      { slug: 'custom-commands', label: 'Custom Commands', icon: Tags, module: 'customCommands' },
      { slug: 'triggers', label: 'Trigger', icon: Zap, module: 'triggers' },
      { slug: 'scheduled', label: 'Geplante Nachrichten', icon: CalendarClock, module: 'scheduled' },
      { slug: 'reminders', label: 'Reminders', icon: ListChecks, module: 'reminders' },
      { slug: 'backups', label: 'Server-Backup', icon: Archive, module: 'backups' },
      { slug: 'embeds', label: 'Embed Builder', icon: BookOpen },
    ],
  },
  { section: 'Logging', items: [{ slug: 'logging', label: 'Logging', icon: ScrollText, module: 'logging' }] },
  { section: 'Benachrichtigungen', items: [{ slug: 'feeds', label: 'Feeds', icon: Rss, module: 'feeds' }] },
  {
    section: 'Erweitert',
    items: [
      { slug: 'premium', label: 'Premium', icon: Crown },
      { slug: 'audit', label: 'Audit-Log', icon: Hash },
      { slug: 'notifications', label: 'Live-Ereignisse', icon: Bell },
    ],
  },
];

export const TIER_LABEL: Record<PlanTier, string> = {
  FREE: 'Free',
  PREMIUM: 'Premium',
  PREMIUM_PLUS: 'Premium Plus',
};
export const TIER_RANK: Record<PlanTier, number> = { FREE: 0, PREMIUM: 1, PREMIUM_PLUS: 2 };
