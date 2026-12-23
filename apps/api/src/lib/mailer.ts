export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Verhindert doppelte E-Mails bei Wiederholungen (gilt bei Resend 24 Stunden). */
  idempotencyKey: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

export class MailError extends Error {
  constructor(
    message: string,
    /** false: Resend lehnt die E-Mail dauerhaft ab, z. B. wegen einer ungültigen Adresse */
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

/** Versand über Resend. Reine Text-E-Mails, damit Eingaben aus Formularen nie als HTML gelten. */
export function createMailer(
  env: { RESEND_API_KEY?: string; MAIL_FROM?: string; LEGAL_CONTACT_EMAIL?: string },
  fetchFn: typeof fetch = fetch,
): Mailer | null {
  const { RESEND_API_KEY: key, MAIL_FROM: from, LEGAL_CONTACT_EMAIL: replyTo } = env;
  if (!key || !from) return null;
  return {
    async send({ to, subject, text, idempotencyKey }) {
      const res = await fetchFn('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          'idempotency-key': idempotencyKey,
        },
        body: JSON.stringify({ from, to: [to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return;
      const body = (await res.json().catch(() => ({}))) as { name?: string };
      // Gleicher Schlüssel mit anderem Inhalt: Die E-Mail ging beim vorigen Versuch schon raus
      if (res.status === 409 && body.name === 'invalid_idempotent_request') return;
      throw new MailError(
        `Resend: ${res.status} ${body.name ?? ''}`.trim(),
        ![400, 422].includes(res.status),
      );
    },
  };
}
