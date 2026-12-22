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
import { BusinessesService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { SearchBusinessesQueryDto } from './dto/search-businesses-query.dto';

@ApiTags('businesses')
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post()
  @ApiOperation({ summary: 'Crea un negocio para el dueño autenticado (status inicial: pending)' })
  @ApiResponse({ status: 201, description: 'Negocio creado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El usuario no tiene rol business_owner' })
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateBusinessDto) {
    return this.businessesService.create(user.sub, dto);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Busca negocios activos, opcionalmente filtrados por ciudad' })
  @ApiResponse({ status: 200, description: 'Lista de negocios activos' })
  search(@Query() query: SearchBusinessesQueryDto) {
    return this.businessesService.findAllPublic(query.city);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Get('me')
  @ApiOperation({ summary: 'Lista los negocios del dueño autenticado' })
  @ApiResponse({ status: 200, description: 'Lista de negocios del dueño' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El usuario no tiene rol business_owner' })
  findMine(@CurrentUser() user: JwtPayload) {
    return this.businessesService.findAllByOwner(user.sub);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un negocio activo por id (vista pública)' })
  @ApiResponse({ status: 200, description: 'Datos públicos del negocio' })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado o no activo' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.businessesService.findOnePublic(id);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un negocio propio' })
  @ApiResponse({ status: 200, description: 'Negocio actualizado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businessesService.update(id, user.sub, dto);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Post(':id/publish')
  @ApiOperation({ summary: 'Publica un negocio propio (pending -> active)' })
  @ApiResponse({ status: 201, description: 'Negocio publicado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  publish(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.businessesService.publish(id, user.sub);
  }

  @ApiBearerAuth()
  @Roles(UserRole.BUSINESS_OWNER)
  @Delete(':id')
  @ApiOperation({ summary: 'Elimina (soft delete) un negocio propio' })
  @ApiResponse({ status: 200, description: 'Negocio eliminado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El negocio no pertenece al usuario autenticado' })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.businessesService.remove(id, user.sub);
  }
}
