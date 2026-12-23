import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DayQueryDto } from '../agenda/dto/agenda.dto';
import { OwnerOnly, Panel } from '../common/decorators/panel.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { BookingsService } from './bookings.service';
import {
  CancelBookingDto,
  CorrectEmailDto,
  CorrectPhoneDto,
  CreateBookingDto,
  CreateManualBookingDto,
  ListBookingsQueryDto,
  NoShowDto,
  RepeatBookingDto,
  RescheduleBookingDto,
} from './dto/create-booking.dto';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Public()
  // Varias personas pueden salir a internet por la misma dirección en datos móviles.
  @Throttle({ default: { limit: 20, ttl: 10 * 60_000 } })
  @Post()
  @ApiOperation({
    summary: 'Reserva uno o varios turnos seguidos, sin cuenta',
    description:
      'Asigna la primera cancha libre entre las pedidas, dentro de una transacción que evita la doble reserva. Queda en pending hasta que se apruebe el depósito, y devuelve en `link` el código de su enlace privado.',
  })
  @ApiResponse({ status: 201, description: 'Reserva creada en estado pending' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 404, description: 'Cancha o negocio no encontrado' })
  @ApiResponse({ status: 409, description: 'La hora ya no está disponible' })
  create(@Body() dto: CreateBookingDto) {
    return this.bookingsService.create(dto);
  }

  @Public()
  @Get('link/:link')
  @ApiOperation({ summary: 'Reserva a la que lleva un enlace privado' })
  findByLink(@Param('link') link: string) {
    return this.bookingsService.findOneByLink(link);
  }

  @Public()
  @Get('link/:link/move-options')
  @ApiOperation({ summary: 'Horas a las que quien reservó puede pasarse' })
  getMoveOptionsByLink(
    @Param('link') link: string,
    @Query() query: DayQueryDto,
  ) {
    return this.bookingsService.getMoveOptionsByLink(link, query.day);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('link/:link/reschedule')
  @ApiOperation({ summary: 'Quien reservó cambia la hora, hasta 24 h antes' })
  rescheduleByLink(
    @Param('link') link: string,
    @Body() dto: RescheduleBookingDto,
  ) {
    return this.bookingsService.rescheduleByLink(link, dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  @Post('link/:link/phone')
  @ApiOperation({
    summary: 'Corrige el celular y reenvía la confirmación',
    description: 'Devuelve el enlace nuevo; el anterior deja de servir.',
  })
  correctPhone(@Param('link') link: string, @Body() dto: CorrectPhoneDto) {
    return this.bookingsService.correctPhone(link, dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 10 * 60_000 } })
  @Post('link/:link/email')
  @ApiOperation({
    summary: 'Corrige el correo y, si está en firme, reenvía la confirmación',
    description: 'Devuelve el enlace nuevo; el anterior deja de servir.',
  })
  correctEmail(@Param('link') link: string, @Body() dto: CorrectEmailDto) {
    return this.bookingsService.correctEmail(link, dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('link/:link/cancel')
  @ApiOperation({
    summary: 'Quien reservó cancela, hasta que empiece',
    description:
      'Con menos de 24 h el negocio se queda con el anticipo. `refundCents` es lo que se le mostró que le devuelven.',
  })
  @ApiResponse({
    status: 409,
    description: 'No se puede cancelar, o cambió lo que se devuelve',
  })
  cancelByLink(@Param('link') link: string, @Body() dto: CancelBookingDto) {
    return this.bookingsService.cancelByLink(link, dto);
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
  @Get('business/:businessId/lapsed')
  @ApiOperation({ summary: 'Clientes que dejaron de venir (Premium)' })
  getLapsed(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.getLapsed(businessId, user.sub);
  }

  @Panel()
  @Post(':id/repeat')
  @ApiOperation({
    summary: 'Aparta la misma hora las semanas que siguen (Premium)',
  })
  repeat(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RepeatBookingDto,
  ) {
    return this.bookingsService.repeat(id, user.sub, dto.weeks);
  }

  @Panel()
  @Post(':id/cancel-following')
  @ApiOperation({
    summary: 'Cancela una reserva de hora fija y las que siguen',
  })
  cancelFollowing(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.cancelFollowing(id, user.sub);
  }

  @OwnerOnly()
  @Get('business/:businessId/history')
  @ApiOperation({
    summary: 'Lo último que pasó en las reservas y por dónde llegan',
  })
  getBusinessHistory(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.bookingsService.getBusinessHistory(businessId, user.sub);
  }

  @Panel()
  @Get(':id/history')
  @ApiOperation({ summary: 'Quién hizo qué con una reserva, y cuándo' })
  getHistory(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.getHistory(id, user.sub);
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
}
