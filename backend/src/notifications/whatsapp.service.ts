import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  CODE_TEMPLATE,
  TEMPLATE_LANGUAGE,
  templateDefinitions,
  type TemplateMessage,
} from './whatsapp-templates';

const GRAPH_URL = 'https://graph.facebook.com/v26.0';
const TIMEOUT_MS = 10_000;

interface GraphError {
  error?: {
    code?: number;
    message?: string;
    error_user_msg?: string;
    error_data?: { details?: string };
  };
}

/** WhatsApp por la Cloud API de Meta, sin intermediarios. */
@Injectable()
export class WhatsAppService implements OnApplicationBootstrap {
  private readonly logger = new Logger(WhatsAppService.name);
  private readonly token: string;
  private readonly phoneNumberId: string;
  private readonly accountId: string;
  /** Con el número de prueba de Meta solo se le puede escribir a estos celulares. */
  private readonly testPhones: string[];
  private approved = new Set<string>();

  constructor(config: ConfigService) {
    const read = (key: string) => config.get<string>(key)?.trim() ?? '';
    this.token = read('WHATSAPP_TOKEN');
    this.phoneNumberId = read('WHATSAPP_PHONE_NUMBER_ID');
    this.accountId = read('WHATSAPP_BUSINESS_ACCOUNT_ID');
    this.testPhones = read('WHATSAPP_TEST_PHONES')
      .split(',')
      .map((phone) => phone.trim())
      .filter(Boolean);
  }

  /** Sin esperar: que Meta esté lenta no puede demorar el arranque. */
  onApplicationBootstrap(): void {
    void this.syncTemplates(true);
    void this.subscribe();
  }

  @Cron(CronExpression.EVERY_HOUR)
  async refreshTemplates(): Promise<void> {
    await this.syncTemplates(false);
  }

  /**
   * Si a ese celular le llegan mensajes; sin celular, si le llegan a cualquiera.
   * Con el número de prueba no se le promete nada a quien no está en la lista.
   */
  canWriteTo(phone?: string): boolean {
    if (!this.token || !this.phoneNumberId) return false;
    if (this.testPhones.length === 0) return true;
    return phone !== undefined && this.testPhones.includes(phone);
  }

  /** Los códigos necesitan una plantilla aparte, que Meta no le aprueba a un negocio nuevo. */
  canSendCodeTo(phone: string): boolean {
    return this.canWriteTo(phone) && this.approved.has(CODE_TEMPLATE);
  }

  /** `reference` vuelve en el webhook, para saber cuál aviso no se entregó. */
  async sendTemplate(
    phone: string,
    { template, params }: TemplateMessage,
    reference: string,
  ): Promise<void> {
    await this.send(phone, {
      type: 'template',
      template: {
        name: template,
        language: { code: TEMPLATE_LANGUAGE },
        components: [{ type: 'body', parameters: params.map(toParameter) }],
      },
      biz_opaque_callback_data: reference,
    });
  }

  async sendCode(phone: string, code: string): Promise<void> {
    const parameters = [toParameter(code)];
    await this.send(phone, {
      type: 'template',
      template: {
        name: CODE_TEMPLATE,
        language: { code: TEMPLATE_LANGUAGE },
        components: [
          { type: 'body', parameters },
          { type: 'button', sub_type: 'url', index: '0', parameters },
        ],
      },
    });
  }

  /** Texto libre: Meta solo lo deja en las 24 horas siguientes a que la persona escriba. */
  async reply(phone: string, body: string): Promise<void> {
    await this.send(phone, { type: 'text', text: { body } });
  }

  isOwnNumber(phoneNumberId: string | undefined): boolean {
    return this.phoneNumberId !== '' && phoneNumberId === this.phoneNumberId;
  }

  private async send(phone: string, message: object): Promise<void> {
    if (!this.token || !this.phoneNumberId) {
      throw new Error(
        'WhatsApp no está configurado (WHATSAPP_TOKEN/WHATSAPP_PHONE_NUMBER_ID)',
      );
    }
    if (!this.canWriteTo(phone)) {
      throw new Error('Ese celular no está en la prueba de WhatsApp');
    }
    await this.call(`${this.phoneNumberId}/messages`, {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      ...message,
    });
  }

  /** Sin esto, Meta puede no mandar al webhook lo que pasa con esta cuenta. Repetirlo no cambia nada. */
  private async subscribe(): Promise<void> {
    if (!this.token || !this.accountId) return;
    await this.call(`${this.accountId}/subscribed_apps`, {}).catch(
      (error: Error) =>
        this.logger.warn(`Meta no conectó el webhook: ${error.message}`),
    );
  }

  /** Crea las plantillas que falten y mira cuáles ya aprobó Meta. */
  private async syncTemplates(createMissing: boolean): Promise<void> {
    if (!this.token || !this.accountId) return;
    const path = `${this.accountId}/message_templates`;
    try {
      const { data } = await this.call<{
        data: { name: string; language: string; status: string }[];
      }>(`${path}?fields=name,language,status&limit=200`);
      const ours = data.filter(
        ({ language }) => language === TEMPLATE_LANGUAGE,
      );
      this.approved = new Set(
        ours.filter((t) => t.status === 'APPROVED').map((t) => t.name),
      );
      if (!createMissing) return;

      const definitions = templateDefinitions();
      const existing = new Set(ours.map(({ name }) => name));
      for (const definition of definitions) {
        if (existing.has(definition.name)) continue;
        await this.call(path, definition).catch((error: Error) =>
          this.logger.warn(
            `Meta no dejó crear la plantilla ${definition.name}: ${error.message}`,
          ),
        );
      }
      const ready = definitions.filter(({ name }) => this.approved.has(name));
      this.logger.log(
        `WhatsApp: ${ready.length} de ${definitions.length} plantillas aprobadas`,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudieron revisar las plantillas de WhatsApp: ${(error as Error).message}`,
      );
    }
  }

  private async call<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(`${GRAPH_URL}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${this.token}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const { error } = (await response.json().catch(() => ({}))) as GraphError;
      const reason =
        error?.error_data?.details ?? error?.error_user_msg ?? error?.message;
      throw new Error(
        `Meta ${response.status} (${error?.code ?? 'sin código'}): ${reason ?? 'sin detalle'}`,
      );
    }
    return (await response.json()) as T;
  }
}

/** Meta rechaza los datos vacíos o con saltos de línea. */
const toParameter = (text: string) => ({
  type: 'text',
  text: text.replace(/\s+/g, ' ').trim() || '-',
});
