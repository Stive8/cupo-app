import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Roles(UserRole.CUSTOMER)
  @Post()
  @ApiOperation({
    summary: 'Crea una reserva sobre un slot disponible',
    description:
      'Reserva un slot dentro de una transacción con lock pesimista para evitar doble reserva. Queda en estado pending hasta que se apruebe el pago del depósito.',
  })
  @ApiResponse({ status: 201, description: 'Reserva creada en estado pending' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 404, description: 'Slot, servicio o negocio no encontrado' })
  @ApiResponse({ status: 409, description: 'El slot no está disponible o ya alcanzó su capacidad' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateBookingDto) {
    return this.bookingsService.create(user.sub, dto);
  }

  @Roles(UserRole.CUSTOMER)
  @Get('me')
  @ApiOperation({ summary: 'Lista las reservas del cliente autenticado' })
  @ApiResponse({ status: 200, description: 'Lista de reservas del usuario' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  findMine(@CurrentUser() user: JwtPayload) {
    return this.bookingsService.findAllByUser(user.sub);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Lista las reservas de un negocio propio' })
  @ApiResponse({ status: 200, description: 'Lista de reservas del negocio' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  findByBusiness(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.findAllByBusiness(businessId, user.sub);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Get('business/:businessId/stats')
  @ApiOperation({ summary: 'Estadísticas de un negocio propio' })
  getBusinessStats(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.getBusinessStats(businessId, user.sub);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Post(':id/cancel-by-business')
  @ApiOperation({ summary: 'Cancela una reserva de un negocio propio' })
  cancelByBusiness(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.cancelByBusiness(id, user.sub);
  }

  @Roles(UserRole.CUSTOMER)
  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Cancela una reserva propia',
    description: 'Solo permitido hasta 24h antes del inicio del slot. Libera el slot a available automáticamente.',
  })
  @ApiResponse({ status: 201, description: 'Reserva cancelada, slot liberado' })
  @ApiResponse({ status: 400, description: 'Fuera de la ventana de cancelación de 24h' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'La reserva no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Reserva o slot no encontrado' })
  @ApiResponse({ status: 409, description: 'La reserva no está en un estado cancelable' })
  cancel(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.cancelByCustomer(id, user.sub);
  }
}
