import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Panel } from '../common/decorators/panel.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { PaymentsService } from './payments.service';
import { CollectPaymentDto } from './dto/collect-payment.dto';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { SimulatePaymentDto } from './dto/simulate-payment.dto';
import type { WompiEvent } from './interfaces/wompi-event.interface';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiBearerAuth()
  @Roles(UserRole.CUSTOMER)
  @Post()
  @ApiOperation({
    summary: 'Inicia el pago del depósito de una reserva propia',
    description:
      'Genera (o reutiliza si ya hay una pendiente) la referencia y firma de integridad para el widget de Wompi.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Datos para iniciar el checkout de Wompi (reference, publicKey, integritySignature)',
  })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'La reserva no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Reserva no encontrada' })
  @ApiResponse({
    status: 409,
    description:
      'La reserva no admite un nuevo pago (ya pagada o no está pending)',
  })
  initiate(@CurrentUser() user: JwtPayload, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.initiate(user.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(UserRole.CUSTOMER, UserRole.BUSINESS_OWNER, UserRole.BUSINESS_STAFF)
  @Get('booking/:bookingId')
  @ApiOperation({
    summary:
      'Obtiene el pago más reciente de una reserva (cliente dueño o dueño del negocio)',
  })
  @ApiResponse({
    status: 200,
    description: 'Pago de la reserva (o null si no existe aún)',
  })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El usuario no tiene acceso a esta reserva',
  })
  @ApiResponse({ status: 404, description: 'Reserva no encontrada' })
  findByBooking(
    @CurrentUser() user: JwtPayload,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.paymentsService.findOneByBooking(bookingId, user);
  }

  @Roles(UserRole.CUSTOMER)
  @Post('booking/:bookingId/simulate')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Simula el resultado del pago (solo con PAYMENTS_SIMULATED=true)',
  })
  simulate(
    @CurrentUser() user: JwtPayload,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() dto: SimulatePaymentDto,
  ) {
    return this.paymentsService.simulate(user.sub, bookingId, dto);
  }

  @Panel()
  @Post('booking/:bookingId/collect')
  @ApiOperation({
    summary: 'Anota que el cliente pagó en el sitio lo que faltaba',
  })
  collect(
    @CurrentUser() user: JwtPayload,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Body() dto: CollectPaymentDto,
  ) {
    return this.paymentsService.collect(bookingId, user.sub, dto);
  }

  @Panel()
  @Delete(':id')
  @ApiOperation({ summary: 'Borra un cobro en el sitio anotado por error' })
  undoCollect(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.paymentsService.undoCollect(id, user.sub);
  }

  @Panel()
  @Delete('booking/:bookingId/refunded')
  @ApiOperation({ summary: 'Deshace la marca de devolución' })
  undoRefunded(
    @CurrentUser() user: JwtPayload,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.paymentsService.undoRefunded(bookingId, user.sub);
  }

  @Panel()
  @Post('booking/:bookingId/refunded')
  @ApiOperation({
    summary:
      'Marca como hecha la devolución de una reserva de un negocio propio',
  })
  markRefunded(
    @CurrentUser() user: JwtPayload,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.paymentsService.markRefunded(bookingId, user.sub);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('webhook')
  @ApiOperation({
    summary: 'Webhook de eventos de transacción de Wompi',
    description:
      'NO usa autenticación de usuario (JWT) — es un endpoint público llamado por Wompi. La autenticidad se valida ' +
      'con la firma HMAC-SHA256 del payload (event.signature.checksum) contra WOMPI_EVENTS_SECRET, comparada con ' +
      'crypto.timingSafeEqual. Cualquier request con firma inválida o ausente se rechaza con 401. El procesamiento ' +
      'es idempotente: reintentos del mismo evento no duplican pagos ni reservas.',
  })
  @ApiResponse({
    status: 200,
    description: 'Evento procesado (o ignorado si el pago ya no está pending)',
  })
  @ApiResponse({
    status: 401,
    description: 'Firma de webhook inválida o ausente',
  })
  @ApiResponse({
    status: 404,
    description: 'Pago o reserva referenciados en el evento no encontrados',
  })
  async webhook(@Body() event: WompiEvent) {
    await this.paymentsService.handleWebhook(event);
    return { received: true };
  }
}
