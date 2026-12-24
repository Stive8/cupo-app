import { CODE_MINUTES } from '../auth/one-time-codes.service';
import { APP_NAME } from '../common/constants';

/** Meta la aprueba en "español" para toda Latinoamérica. */
export const TEMPLATE_LANGUAGE = 'es';

/**
 * Plantillas de los avisos. WhatsApp solo deja escribirle primero a alguien con un
 * texto que Meta haya aprobado. Se crean solas al arrancar (`WhatsAppService`).
 * Reglas de Meta: el texto no puede empezar ni terminar en un dato.
 * Un texto aprobado no cambia al cambiarlo aquí: hay que ponerle otro nombre.
 */
export const TEMPLATES = {
  cupo_reserva_confirmada: {
    body: 'Tu reserva de {{1}} en {{2}} para el {{3}} quedó confirmada. Para verla, cambiarla o cancelarla entra a {{4}} cuando quieras.',
    example: [
      'Fútbol 5',
      'Cancha El Gol',
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'https://cupo.example/r/abc123',
    ],
  },
  cupo_recordatorio: {
    body: 'Te recordamos que el {{1}} tienes tu reserva de {{2}} en {{3}}. Si necesitas cambiarla o cancelarla, {{4}} con tiempo.',
    example: [
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'Fútbol 5',
      'Cancha El Gol',
      'entra a https://cupo.example/r/abc123',
    ],
  },
  cupo_reserva_cancelada: {
    body: 'Tu reserva de {{1}} en {{2}} para el {{3}} fue cancelada. Motivo: {{4}} Si tienes dudas, escríbele al negocio.',
    example: [
      'Fútbol 5',
      'Cancha El Gol',
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'la canceló el negocio.',
    ],
  },
  cupo_reserva_cambiada: {
    body: 'Tu reserva en {{1}} cambió: ahora es el {{2}} y es de {{3}}. Para verla, cambiarla o cancelarla entra a {{4}} cuando quieras.',
    example: [
      'Cancha El Gol',
      'viernes, 15 de enero de 2027, 8:00 p. m.',
      'Fútbol 5',
      'https://cupo.example/r/abc123',
    ],
  },
  cupo_negocio_nueva_reserva: {
    body: `Nueva reserva para el {{1}}: {{2}} en {{3}}. Cliente: {{4}}. Ya quedó en tu agenda de ${APP_NAME}.`,
    example: [
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'Fútbol 5',
      'Cancha El Gol',
      'Ana Ruiz, +573001234567',
    ],
  },
  cupo_negocio_anticipo: {
    body: 'Nueva reserva para el {{1}}: {{2}} en {{3}}. Cliente: {{4}}. Debe pagarte un anticipo de {{5}}: cuando te llegue, confírmalo en tu agenda para que la reserva quede aprobada.',
    example: [
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'Fútbol 5',
      'Cancha El Gol',
      'Ana Ruiz, +573001234567',
      '$20.000',
    ],
  },
  cupo_negocio_cancelada: {
    body: `La reserva de {{1}} en {{2}} para el {{3}} fue cancelada. Motivo: {{4}} Míralo en tu agenda de ${APP_NAME}.`,
    example: [
      'Fútbol 5',
      'Cancha El Gol',
      'viernes, 15 de enero de 2027, 7:00 p. m.',
      'la canceló quien reservó.',
    ],
  },
  cupo_negocio_cambiada: {
    body: `Cambió una reserva en {{1}}: ahora es el {{2}} y es de {{3}}. Cliente: {{4}}. Ya está al día en tu agenda de ${APP_NAME}.`,
    example: [
      'Cancha El Gol',
      'viernes, 15 de enero de 2027, 8:00 p. m.',
      'Fútbol 5',
      'Ana Ruiz, +573001234567',
    ],
  },
} as const satisfies Record<string, { body: string; example: string[] }>;

export type TemplateName = keyof typeof TEMPLATES;

export interface TemplateMessage {
  template: TemplateName;
  params: string[];
}

/** El mismo texto del WhatsApp, para el correo. */
export const renderTemplate = ({ template, params }: TemplateMessage): string =>
  TEMPLATES[template].body.replace(
    /\{\{(\d+)\}\}/g,
    (_, position: string) => params[Number(position) - 1],
  );

/**
 * El texto de los códigos lo pone Meta. Solo la deja crear con el negocio verificado
 * y un límite de 2.000 clientes al día: hasta entonces no salen códigos por WhatsApp.
 */
export const CODE_TEMPLATE = 'cupo_codigo';

/** Lo que Meta pide para crear cada plantilla. */
export const templateDefinitions = (): {
  name: string;
  [field: string]: unknown;
}[] => [
  ...Object.entries(TEMPLATES).map(([name, { body, example }]) => ({
    name,
    language: TEMPLATE_LANGUAGE,
    category: 'UTILITY',
    components: [
      { type: 'BODY', text: body, example: { body_text: [[...example]] } },
    ],
  })),
  {
    name: CODE_TEMPLATE,
    language: TEMPLATE_LANGUAGE,
    category: 'AUTHENTICATION',
    components: [
      { type: 'BODY', add_security_recommendation: true },
      { type: 'FOOTER', code_expiration_minutes: CODE_MINUTES },
      { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE' }] },
    ],
  },
];
