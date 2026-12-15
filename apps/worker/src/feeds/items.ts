/** Normalisiertes Feed-Element, unabhängig von der Quelle. */
export interface FeedItem {
  id: string;
  title: string;
  url: string;
  description?: string;
  imageUrl?: string;
  author?: string;
  publishedAt?: Date;
  extra?: Record<string, string>;
}

export interface FeedState {
  seen?: string[];
  initialized?: boolean;
  live?: boolean;
  streamId?: string;
}

const MAX_SEEN = 100;

/**
 * Ermittelt neue Elemente gegenüber dem gespeicherten Zustand. Beim ersten Abruf wird nur der
 * Zustand initialisiert (kein Nachrichtenschwall für alte Einträge).
 */
export function diffItems(
  items: FeedItem[],
  state: FeedState,
  maxPerPoll = 5,
): { fresh: FeedItem[]; state: FeedState } {
  const seen = new Set(state.seen ?? []);
  const ids = items.map((i) => i.id);
  if (!state.initialized)
    return { fresh: [], state: { ...state, initialized: true, seen: ids.slice(0, MAX_SEEN) } };
  const fresh = items
    .filter((i) => !seen.has(i.id))
    .slice(0, maxPerPoll)
    .reverse();
  const nextSeen = [...ids, ...(state.seen ?? [])]
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .slice(0, MAX_SEEN);
  return { fresh, state: { ...state, initialized: true, seen: nextSeen } };
}
