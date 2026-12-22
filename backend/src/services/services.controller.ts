import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { ServicesService } from './services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post()
  @ApiOperation({ summary: 'Crea un servicio para un negocio propio' })
  @ApiResponse({ status: 201, description: 'Servicio creado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateServiceDto) {
    return this.servicesService.create(user.sub, dto);
  }

  @Public()
  @Get('business/:businessId')
  @ApiOperation({ summary: 'Lista los servicios activos de un negocio' })
  @ApiResponse({ status: 200, description: 'Lista de servicios activos' })
  findAllByBusiness(@Param('businessId', ParseUUIDPipe) businessId: string) {
    return this.servicesService.findAllByBusiness(businessId);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un servicio propio' })
  @ApiResponse({ status: 200, description: 'Servicio actualizado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El servicio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Servicio no encontrado' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.servicesService.update(id, user.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Delete(':id')
  @ApiOperation({ summary: 'Elimina (soft delete) un servicio propio' })
  @ApiResponse({ status: 200, description: 'Servicio eliminado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El servicio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Servicio no encontrado' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicesService.remove(id, user.sub);
  }
}
