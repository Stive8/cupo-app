import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { APP_NAME } from '../common/constants';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

export interface Email {
  to: string;
  subject: string;
  /** Texto simple; una línea en blanco separa los párrafos. */
  text: string;
}

const HTML_ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

const toHtml = (text: string): string =>
  text
    .replace(/[&<>"]/g, (char) => HTML_ENTITIES[char])
    .split('\n\n')
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join('');

/**
 * Envía por Resend si está configurado y si no, por Brevo, que deja escribirle a
 * cualquiera sin tener dominio propio. Brevo va por su API: Render gratis bloquea SMTP.
 */
@Injectable()
export class EmailService {
  private readonly resend: Resend | null;
  private readonly resendFrom: string;
  private readonly brevoKey: string;
  private readonly brevoFrom: string;

  constructor(config: ConfigService) {
    const read = (key: string) => config.get<string>(key)?.trim() ?? '';
    const resendKey = read('RESEND_API_KEY');
    this.resendFrom = read('RESEND_FROM_EMAIL');
    this.resend = resendKey && this.resendFrom ? new Resend(resendKey) : null;
    this.brevoKey = read('BREVO_API_KEY');
    this.brevoFrom = read('BREVO_FROM_EMAIL');
  }

  canSend(): boolean {
    return this.resend !== null || this.hasBrevo();
  }

  async send(email: Email): Promise<void> {
    if (this.resend) return this.sendWithResend(this.resend, email);
    if (this.hasBrevo()) return this.sendWithBrevo(email);
    throw new Error('El correo no está configurado (BREVO_* o RESEND_*)');
  }

  private hasBrevo(): boolean {
    return this.brevoKey !== '' && this.brevoFrom !== '';
  }

  private async sendWithResend(resend: Resend, email: Email): Promise<void> {
    // Resend no lanza excepciones: devuelve el error en la respuesta.
    const { error } = await resend.emails.send({
      from: this.resendFrom,
      ...email,
    });
    if (error) throw new Error(`Resend: ${error.message}`);
  }

  private async sendWithBrevo({ to, subject, text }: Email): Promise<void> {
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: {
        'api-key': this.brevoKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: APP_NAME, email: this.brevoFrom },
        to: [{ email: to }],
        subject,
        htmlContent: toHtml(text),
        textContent: text,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Brevo ${response.status}: ${await response.text()}`);
    }
  }
}
