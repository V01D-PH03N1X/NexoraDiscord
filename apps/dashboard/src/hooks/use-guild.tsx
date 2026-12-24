'use client';
import type { ConfigurableModule, GuildMetaDTO, ModuleConfigs, ModuleKey } from '@nexora/shared';
import { useToast } from '@nexora/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';
import { api, errorMessage } from '@/lib/api';
import { t } from '@nexora/shared';

export const GuildContext = createContext<{ guildId: string; meta: GuildMetaDTO } | null>(null);

export function useGuild() {
  const ctx = useContext(GuildContext);
  if (!ctx) throw new Error(t('useGuild außerhalb eines Servers'));
  return ctx;
}

export function useGuildMeta(guildId: string) {
  return useQuery({
    queryKey: ['guild', guildId, 'meta'],
    queryFn: () => api<GuildMetaDTO>(`/guilds/${guildId}/meta`),
  });
}

export interface GuildSettingsDTO {
  guildId: string;
  enabled: Record<ModuleKey, boolean>;
  configs: ModuleConfigs;
  /** Vom Plattformbetreiber per Notschalter abgeschaltete Module. */
  platformDisabled: ModuleKey[];
}

export function useSettings() {
  const { guildId } = useGuild();
  return useQuery({
    queryKey: ['guild', guildId, 'modules'],
    queryFn: () => api<GuildSettingsDTO>(`/guilds/${guildId}/modules`),
  });
}

export function useSaveModule<M extends ConfigurableModule>(module: M) {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (config: ModuleConfigs[M]) =>
      api(`/guilds/${guildId}/modules/${module}`, { method: 'PUT', body: { config } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] });
      const on = qc.getQueryData<GuildSettingsDTO>(['guild', guildId, 'modules'])?.enabled[module];
      toast.success(
        t('Gespeichert'),
        on === false
          ? t('Das Modul ist noch ausgeschaltet. Die Änderungen wirken, sobald du es einschaltest.')
          : t('Die Änderungen sind sofort für den Bot aktiv.'),
      );
    },
    onError: (e) => toast.error(t('Speichern fehlgeschlagen'), errorMessage(e)),
  });
}

export function useToggleModule() {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ module, enabled }: { module: ModuleKey; enabled: boolean }) =>
      api(`/guilds/${guildId}/modules/${module}/enabled`, { method: 'PATCH', body: { enabled } }),
    onMutate: async ({ module, enabled }) => {
      await qc.cancelQueries({ queryKey: ['guild', guildId, 'modules'] });
      qc.setQueryData<GuildSettingsDTO>(['guild', guildId, 'modules'], (old) =>
        old ? { ...old, enabled: { ...old.enabled, [module]: enabled } } : old,
      );
    },
    onSuccess: (_d, v) => toast.success(v.enabled ? t('Modul aktiviert') : t('Modul deaktiviert')),
    onError: (e) => toast.error(t('Änderung fehlgeschlagen'), errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ['guild', guildId, 'modules'] }),
  });
}

/** Generische CRUD-Hooks für serverbezogene Sammlungen (Automod-Regeln, Tags, Feeds …). */
export function useCollection<T extends { id: string }>(path: string) {
  const { guildId } = useGuild();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ['guild', guildId, path];
  const list = useQuery({ queryKey: key, queryFn: () => api<T[]>(`/guilds/${guildId}${path}`) });
  const invalidate = () => qc.invalidateQueries({ queryKey: key });
  const create = useMutation({
    mutationFn: (body: unknown) => api<T>(`/guilds/${guildId}${path}`, { method: 'POST', body }),
    onSuccess: () => {
      void invalidate();
      toast.success(t('Erstellt'));
    },
    onError: (e) => toast.error(t('Erstellen fehlgeschlagen'), errorMessage(e)),
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) =>
      api<T>(`/guilds/${guildId}${path}/${id}`, { method: 'PUT', body }),
    onSuccess: () => {
      void invalidate();
      toast.success(t('Gespeichert'));
    },
    onError: (e) => toast.error(t('Speichern fehlgeschlagen'), errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/guilds/${guildId}${path}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void invalidate();
      toast.success(t('Gelöscht'));
    },
    onError: (e) => toast.error(t('Löschen fehlgeschlagen'), errorMessage(e)),
  });
  return { list, create, update, remove, invalidate };
}

/** Limit eines Features für den aktuellen Server (-1 = unbegrenzt). */
export function useLimit(feature: string) {
  const { meta } = useGuild();
  return meta.entitlements.limits[feature] ?? 0;
}
