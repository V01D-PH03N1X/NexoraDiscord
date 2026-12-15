import type { Redis } from 'ioredis';

/** Schnittstelle wie `IIdentifyThrottler` aus @discordjs/ws (strukturell kompatibel). */
export interface IdentifyThrottler {
  waitForIdentify(shardId: number, signal: AbortSignal): Promise<void>;
}

/** Discord erlaubt pro Bucket (shardId % max_concurrency) ein IDENTIFY alle 5 Sekunden. */
const IDENTIFY_WINDOW_MS = 5_500;

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason ?? new Error('aborted'));
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(signal.reason ?? new Error('aborted'));
      },
      { once: true },
    );
  });
}

/**
 * Hostübergreifende IDENTIFY-Drosselung über Redis. Ohne sie würden mehrere Bot-Hosts
 * (Sharding über mehrere Hosts) beim gleichzeitigen Start Discords Identify-Limit überschreiten.
 */
export class RedisIdentifyThrottler implements IdentifyThrottler {
  constructor(
    private readonly redis: Redis,
    private readonly maxConcurrency: number,
    private readonly prefix = 'nexora:identify',
  ) {}

  bucketKey(shardId: number): string {
    return `${this.prefix}:${shardId % Math.max(1, this.maxConcurrency)}`;
  }

  async waitForIdentify(shardId: number, signal: AbortSignal): Promise<void> {
    const key = this.bucketKey(shardId);
    for (;;) {
      if (signal.aborted) throw signal.reason ?? new Error('aborted');
      const ok = await this.redis.set(key, String(shardId), 'PX', IDENTIFY_WINDOW_MS, 'NX');
      if (ok === 'OK') return;
      const ttl = await this.redis.pttl(key);
      await sleep(Math.max(100, ttl > 0 ? ttl : 250), signal);
    }
  }
}
