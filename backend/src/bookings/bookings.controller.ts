import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DayQueryDto } from '../agenda/dto/agenda.dto';
import { Panel } from '../common/decorators/panel.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { BookingsService } from './bookings.service';
import {
  CreateBookingDto,
  CreateManualBookingDto,
  ListBookingsQueryDto,
  NoShowDto,
  RescheduleBookingDto,
} from './dto/create-booking.dto';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Roles(UserRole.CUSTOMER)
  @Post()
  @ApiOperation({
    summary: 'Reserva uno o varios turnos seguidos',
    description:
      'Reserva dentro de una transacción que bloquea la cancha, para evitar doble reserva. Queda en estado pending hasta que se apruebe el pago del depósito.',
  })
  @ApiResponse({ status: 201, description: 'Reserva creada en estado pending' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 404, description: 'Cancha o negocio no encontrado' })
  @ApiResponse({ status: 409, description: 'La hora ya no está disponible' })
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

  @Panel()
  @Get('business/:businessId')
  @ApiOperation({
    summary: 'Reservas de un negocio: todas, las de un día o las próximas',
  })
  findByBusiness(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListBookingsQueryDto,
  ) {
    return this.bookingsService.findAllByBusiness(businessId, user.sub, query);
  }

  @Panel()
  @Post('business/:businessId')
  @ApiOperation({ summary: 'Aparta un turno a nombre de un cliente' })
  createByBusiness(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateManualBookingDto,
  ) {
    return this.bookingsService.createByBusiness(businessId, user.sub, dto);
  }

  @Panel()
  @Get('business/:businessId/tasks')
  @ApiOperation({ summary: 'Lo que falta cobrar y devolver' })
  getTasks(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.getTasks(businessId, user.sub);
  }

  @Panel()
  @Get('business/:businessId/customers')
  @ApiOperation({ summary: 'Clientes que han reservado en el negocio' })
  getCustomers(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.getCustomers(businessId, user.sub);
  }

  @Panel()
  @Get(':id/move-options')
  @ApiOperation({ summary: 'Horas libres para mover una reserva' })
  getMoveOptions(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DayQueryDto,
  ) {
    return this.bookingsService.getMoveOptions(id, user.sub, query.day);
  }

  @Panel()
  @Post(':id/reschedule')
  @ApiOperation({ summary: 'Cambia la hora o la cancha de una reserva' })
  reschedule(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RescheduleBookingDto,
  ) {
    return this.bookingsService.reschedule(id, user.sub, dto);
  }

  @Panel()
  @Post(':id/no-show')
  @ApiOperation({ summary: 'Marca o desmarca que el cliente no llegó' })
  setNoShow(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NoShowDto,
  ) {
    return this.bookingsService.setNoShow(id, user.sub, dto.noShow);
  }

  @Panel()
  @Post(':id/cancel-by-business')
  @ApiOperation({ summary: 'El negocio cancela una reserva' })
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
    description:
      'Solo permitido hasta 24h antes del inicio. La hora queda libre de inmediato.',
  })
  @ApiResponse({ status: 201, description: 'Reserva cancelada, hora libre' })
  @ApiResponse({
    status: 400,
    description: 'Fuera de la ventana de cancelación de 24h',
  })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'La reserva no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Reserva no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'La reserva no está en un estado cancelable',
  })
  cancel(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.cancelByCustomer(id, user.sub);
  }
}
