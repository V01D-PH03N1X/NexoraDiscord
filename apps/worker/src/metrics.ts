import type { Job, Queue, Worker } from 'bullmq';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/** Prometheus-Metriken des Workers: Job-Durchsatz, -Dauer und Warteschlangenlängen. */
export function createWorkerMetrics(workers: Worker[], queues: Queue[]): Registry {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry, prefix: 'nexora_worker_' });

  const done = new Counter({
    name: 'nexora_worker_jobs_completed_total',
    help: 'Erfolgreich abgeschlossene Jobs',
    labelNames: ['queue', 'job'] as const,
    registers: [registry],
  });
  const failed = new Counter({
    name: 'nexora_worker_jobs_failed_total',
    help: 'Fehlgeschlagene Jobs',
    labelNames: ['queue', 'job'] as const,
    registers: [registry],
  });
  const duration = new Histogram({
    name: 'nexora_worker_job_duration_seconds',
    help: 'Laufzeit der Jobs',
    labelNames: ['queue', 'job'] as const,
    buckets: [0.05, 0.1, 0.5, 1, 2.5, 5, 15, 30, 60, 300],
    registers: [registry],
  });
  const observe = (job: Job | undefined) => {
    if (job?.processedOn && job.finishedOn)
      duration.observe({ queue: job.queueName, job: job.name }, (job.finishedOn - job.processedOn) / 1000);
  };
  for (const w of workers) {
    w.on('completed', (job) => {
      done.inc({ queue: job.queueName, job: job.name });
      observe(job);
    });
    w.on('failed', (job) => {
      failed.inc({ queue: job?.queueName ?? w.name, job: job?.name ?? 'unknown' });
      observe(job);
    });
  }

  new Gauge({
    name: 'nexora_worker_queue_jobs',
    help: 'Jobs pro Warteschlange und Status',
    labelNames: ['queue', 'state'] as const,
    registers: [registry],
    async collect() {
      this.reset();
      for (const q of queues) {
        const counts = await q
          .getJobCounts('waiting', 'active', 'delayed', 'failed')
          .catch(() => ({}) as Record<string, number>);
        for (const [state, n] of Object.entries(counts)) this.set({ queue: q.name, state }, n);
      }
    },
  });
  return registry;
}
