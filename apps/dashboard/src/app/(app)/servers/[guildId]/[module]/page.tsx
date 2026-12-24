'use client';
import { EmptyState } from '@nexora/ui';
import { FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { use, type ComponentType } from 'react';
import { AutomodPage } from '@/components/modules/automod';
import { AutoPurgePage } from '@/components/modules/auto-purge';
import { AutorolesPage } from '@/components/modules/autoroles';
import { EmbedsPage, FeedsPage, RemindersPage, ScheduledPage } from '@/components/modules/automation';
import { CustomCommandsPage, TriggersPage } from '@/components/modules/commands';
import { BackupsPage } from '@/components/modules/backups';
import { BirthdaysPage } from '@/components/modules/birthdays';
import { CamOnlyPage } from '@/components/modules/cam-only';
import { CountingPage, QuizPage } from '@/components/modules/counting-quiz';
import { FunPage, StarboardPage, StickyPage, SuggestionsPage } from '@/components/modules/community';
import {
  AuditPage,
  BrandingPage,
  CommandsPage,
  LiveEventsPage,
  PremiumPage,
} from '@/components/modules/extras';
import { GeneralSettings } from '@/components/modules/general';
import { GiveawaysPage } from '@/components/modules/giveaways';
import { ImportPage } from '@/components/modules/import-carl';
import { InsightsPage } from '@/components/modules/insights';
import { LevelsPage } from '@/components/modules/levels';
import { LfgPage, QotdPage } from '@/components/modules/lfg-qotd';
import { LoggingPage } from '@/components/modules/logging';
import { CasesPage, ModerationSettings } from '@/components/modules/moderation';
import { ReactionRolesPage } from '@/components/modules/reaction-roles';
import { StatChannelsPage } from '@/components/modules/stat-channels';
import { TempVoicePage } from '@/components/modules/temp-voice';
import { TicketsPage } from '@/components/modules/tickets';
import { WelcomePage } from '@/components/modules/welcome';
import { SetupPage } from '@/components/setup/wizard';
import { t } from '@nexora/shared';

/** Zuordnung Navigationspfad → Seite (siehe components/layout/nav.ts). */
const PAGES: Record<string, ComponentType> = {
  setup: SetupPage,
  insights: InsightsPage,
  settings: GeneralSettings,
  commands: CommandsPage,
  import: ImportPage,
  branding: BrandingPage,
  moderation: ModerationSettings,
  cases: CasesPage,
  automod: AutomodPage,
  'auto-purge': AutoPurgePage,
  'reaction-roles': ReactionRolesPage,
  autoroles: AutorolesPage,
  welcome: WelcomePage,
  levels: LevelsPage,
  suggestions: SuggestionsPage,
  tickets: TicketsPage,
  starboard: StarboardPage,
  sticky: StickyPage,
  'temp-channels': TempVoicePage,
  'cam-only': CamOnlyPage,
  birthdays: BirthdaysPage,
  giveaways: GiveawaysPage,
  counting: CountingPage,
  quiz: QuizPage,
  lfg: LfgPage,
  qotd: QotdPage,
  'stat-channels': StatChannelsPage,
  backups: BackupsPage,
  fun: FunPage,
  'custom-commands': CustomCommandsPage,
  triggers: TriggersPage,
  scheduled: ScheduledPage,
  reminders: RemindersPage,
  embeds: EmbedsPage,
  logging: LoggingPage,
  feeds: FeedsPage,
  premium: PremiumPage,
  audit: AuditPage,
  notifications: LiveEventsPage,
};

export default function ModulePage({ params }: { params: Promise<{ guildId: string; module: string }> }) {
  const { guildId, module } = use(params);
  const Page = PAGES[module];
  if (!Page) {
    return (
      <EmptyState
        icon={<FileQuestion />}
        title={t('Seite nicht gefunden')}
        action={
          <Link href={`/servers/${guildId}`} className="text-sm text-primary hover:underline">
            {t('Zur Übersicht')}
          </Link>
        }
      />
    );
  }
  return <Page />;
}
