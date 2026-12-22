import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { SlotsService } from './slots.service';
import { CreateSlotDto } from './dto/create-slot.dto';
import { CreateSlotsBulkDto } from './dto/create-slots-bulk.dto';
import { UpdateSlotDto } from './dto/update-slot.dto';
import { ListSlotsQueryDto } from './dto/list-slots-query.dto';

@ApiTags('slots')
@Controller('slots')
export class SlotsController {
  constructor(private readonly slotsService: SlotsService) {}

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post()
  @ApiOperation({ summary: 'Crea un slot de disponibilidad para un servicio de un negocio propio' })
  @ApiResponse({ status: 201, description: 'Slot creado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO) o endTime <= startTime' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Negocio o servicio no encontrado' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateSlotDto) {
    return this.slotsService.create(user.sub, dto);
  }

  @Roles(UserRole.BUSINESS_OWNER)
  @Post('bulk')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crea horarios repetidos para un servicio de un negocio propio' })
  createBulk(@CurrentUser() user: JwtPayload, @Body() dto: CreateSlotsBulkDto) {
    return this.slotsService.createBulk(user.sub, dto);
  }

  @Public()
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Lista los slots disponibles de un negocio (opcionalmente filtrados por rango de fechas)' })
  @ApiResponse({ status: 200, description: 'Lista de slots disponibles' })
  findAvailableByBusiness(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListSlotsQueryDto,
  ) {
    return this.slotsService.findAvailableByBusiness(businessId, query);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Get('business/:businessId/manage')
  @ApiOperation({ summary: 'Lista todos los slots de un negocio propio (incluye booked/blocked)' })
  @ApiResponse({ status: 200, description: 'Lista completa de slots del negocio' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  findAllByBusiness(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.slotsService.findAllByBusiness(businessId, user.sub);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch(':id')
  @ApiOperation({ summary: 'Edita un slot propio (solo si está disponible)' })
  @ApiResponse({ status: 200, description: 'Slot actualizado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO) o endTime <= startTime' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El slot no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Slot no encontrado' })
  @ApiResponse({ status: 409, description: 'El slot no está en estado available' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSlotDto,
  ) {
    return this.slotsService.update(id, user.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post(':id/block')
  @ApiOperation({ summary: 'Bloquea un slot propio disponible' })
  @ApiResponse({ status: 201, description: 'Slot bloqueado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El slot no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Slot no encontrado' })
  @ApiResponse({ status: 409, description: 'El slot no está en estado available' })
  block(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.slotsService.block(id, user.sub);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post(':id/unblock')
  @ApiOperation({ summary: 'Desbloquea un slot propio bloqueado' })
  @ApiResponse({ status: 201, description: 'Slot desbloqueado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El slot no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Slot no encontrado' })
  @ApiResponse({ status: 409, description: 'El slot no está en estado blocked' })
  unblock(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.slotsService.unblock(id, user.sub);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Delete(':id')
  @ApiOperation({ summary: 'Elimina un slot propio disponible' })
  @ApiResponse({ status: 200, description: 'Slot eliminado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El slot no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Slot no encontrado' })
  @ApiResponse({ status: 409, description: 'El slot no está en estado available' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.slotsService.remove(id, user.sub);
  }
}
