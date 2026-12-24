import {
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import {
  type WhatsAppEvent,
  WhatsAppWebhookService,
} from './whatsapp-webhook.service';

/** Lo llama Meta, no la web: se comprueba con la clave secreta de la app de Meta. */
@ApiExcludeController()
@Public()
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller('notifications/whatsapp')
export class WhatsAppWebhookController {
  constructor(private readonly webhook: WhatsAppWebhookService) {}

  /** Al conectar el webhook, Meta espera de vuelta su reto tal cual, sin el formato de la API. */
  @Get()
  verify(@Query() query: Record<string, unknown>, @Res() res: Response): void {
    if (
      query['hub.mode'] !== 'subscribe' ||
      !this.webhook.isVerifyToken(query['hub.verify_token'])
    ) {
      throw new ForbiddenException('El token de verificación no coincide');
    }
    res.type('text/plain').send(String(query['hub.challenge']));
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature?: string,
  ) {
    if (!this.webhook.isSigned(req.rawBody, signature)) {
      throw new UnauthorizedException('Firma de webhook inválida');
    }
    await this.webhook.handle(req.body as WhatsAppEvent);
    return { received: true };
  }
}
