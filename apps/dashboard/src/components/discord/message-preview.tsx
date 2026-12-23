'use client';
import type { EmbedData, MessageTemplate } from '@nexora/shared';
import { t } from '@nexora/shared';
import { useContext } from 'react';
import { GuildContext } from '@/hooks/use-guild';
import { renderInline, renderMarkdown } from './markdown';
import { previewVariables } from './variables';

function safeUrl(u?: string): string | undefined {
  return u && /^https:\/\//.test(u) ? u : undefined;
}

/** Setzt Beispielwerte ein; Servername und Kanal stammen vom echten Server. */
function usePreviewText(channelId?: string | null) {
  const meta = useContext(GuildContext)?.meta;
  const channels = meta?.channels ?? [];
  const channel =
    channels.find((c) => c.id === channelId) ??
    channels.filter((c) => c.type === 0).sort((a, b) => a.position - b.position)[0];
  return (s: string | undefined) =>
    s
      ? previewVariables(s, { guildName: meta?.guild.name, memberCount: meta?.guild.memberCount, channel })
      : '';
}

export function EmbedPreview({ embed, channelId }: { embed: EmbedData; channelId?: string | null }) {
  const v = usePreviewText(channelId);
  const title = (s?: string) => renderInline(v(s), { mentions: false });
  const inlineRows: EmbedData['fields'][] = [];
  for (const f of embed.fields ?? []) {
    const last = inlineRows[inlineRows.length - 1];
    if (f.inline && last && last.length < 3 && last.every((x) => x.inline)) last.push(f);
    else inlineRows.push([f]);
  }
  return (
    <div
      className="mt-1 flex max-w-[520px] overflow-hidden rounded"
      style={{ background: 'var(--dp-embed)' }}
    >
      <div className="w-1 shrink-0" style={{ background: embed.color ?? '#1e1f22' }} />
      <div className="flex min-w-0 flex-1 gap-3 p-3 pr-4">
        <div className="min-w-0 flex-1 space-y-1.5 text-sm">
          {embed.author?.name && (
            <div className="flex items-center gap-2 text-xs font-semibold">
              {safeUrl(embed.author.iconUrl) && (
                <img src={safeUrl(embed.author.iconUrl)} alt="" className="size-5 rounded-full" />
              )}
              {v(embed.author.name)}
            </div>
          )}
          {embed.title && (
            <div className="font-semibold text-white">
              {safeUrl(embed.url) ? (
                <a href={safeUrl(embed.url)}>{title(embed.title)}</a>
              ) : (
                title(embed.title)
              )}
            </div>
          )}
          {embed.description && (
            <div className="whitespace-pre-wrap break-words">{renderMarkdown(v(embed.description))}</div>
          )}
          {inlineRows.length > 0 && (
            <div className="space-y-2 pt-1">
              {inlineRows.map((row, i) => (
                <div
                  key={i}
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}
                >
                  {row.map((f, j) => (
                    <div key={j} className="min-w-0">
                      <div className="text-xs font-semibold text-white">{title(f.name)}</div>
                      <div className="whitespace-pre-wrap break-words text-sm">
                        {renderMarkdown(v(f.value))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
          {safeUrl(embed.imageUrl) && (
            <img src={safeUrl(embed.imageUrl)} alt="" className="mt-2 max-h-72 rounded" />
          )}
          {(embed.footer?.text || embed.timestamp) && (
            <div className="flex items-center gap-2 pt-1 text-xs" style={{ color: 'var(--dp-muted)' }}>
              {safeUrl(embed.footer?.iconUrl) && (
                <img src={safeUrl(embed.footer?.iconUrl)} alt="" className="size-5 rounded-full" />
              )}
              {v(embed.footer?.text)}
              {embed.footer?.text && embed.timestamp && ' • '}
              {embed.timestamp && t('Heute um 12:00')}
            </div>
          )}
        </div>
        {safeUrl(embed.thumbnailUrl) && (
          <img src={safeUrl(embed.thumbnailUrl)} alt="" className="size-20 shrink-0 rounded object-cover" />
        )}
      </div>
    </div>
  );
}

/** Nachrichtenvorschau im Stil eines Chat-Clients (eigene Gestaltung, keine fremden Assets). */
export function MessagePreview({
  message,
  botName = 'Yukora',
  channelId,
  children,
}: {
  message: Partial<MessageTemplate>;
  botName?: string;
  /** Kanal, in den gesendet wird, für `{channel(mention)}`. */
  channelId?: string | null;
  children?: React.ReactNode;
}) {
  const content = usePreviewText(channelId)(message.content);
  return (
    <div className="discord-preview rounded-lg p-4 text-[15px] leading-relaxed">
      <div className="flex gap-3">
        <img src="/icon.svg" alt="" className="size-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-medium text-white">{botName}</span>
            <span className="rounded bg-indigo-500 px-1 text-[10px] font-semibold text-white">
              {t('APP')}
            </span>
            <span className="text-xs" style={{ color: 'var(--dp-muted)' }}>
              {t('Heute um 12:00')}
            </span>
          </div>
          {content && <div className="whitespace-pre-wrap break-words">{renderMarkdown(content)}</div>}
          {message.embed && <EmbedPreview embed={message.embed} channelId={channelId} />}
          {children}
          {!content && !message.embed && !children && (
            <p className="italic" style={{ color: 'var(--dp-muted)' }}>
              {t('Leere Nachricht')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
