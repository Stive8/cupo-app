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
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { OwnerOnly, Panel } from '../common/decorators/panel.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/entities/user.entity';
import { BusinessReviewsService } from './business-reviews.service';
import { BusinessesService } from './businesses.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { UpdateBusinessDto } from './dto/update-business.dto';
import { ReviewBusinessDto } from './dto/review-business.dto';
import { BusinessStatus } from './entities/business.entity';
import { SearchBusinessesQueryDto } from './dto/search-businesses-query.dto';

@ApiTags('businesses')
@Controller('businesses')
export class BusinessesController {
  constructor(
    private readonly businessesService: BusinessesService,
    private readonly reviews: BusinessReviewsService,
  ) {}

  @OwnerOnly()
  @Post()
  @ApiOperation({
    summary:
      'Crea un negocio para el dueño autenticado con sus canchas, y lo deja en revisión',
  })
  @ApiResponse({ status: 201, description: 'Negocio creado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El usuario no maneja negocios' })
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateBusinessDto,
  ) {
    const business = await this.businessesService.create(user.sub, dto);
    // Sin esperar al correo: quien se registra no tiene por qué.
    void this.reviews.announce(business);
    return business;
  }

  @Roles(UserRole.ADMIN)
  @Post('admin/:id/review')
  @ApiOperation({ summary: 'Aprueba, devuelve o suspende un negocio' })
  @ApiResponse({ status: 400, description: 'Falta la razón' })
  @ApiResponse({ status: 403, description: 'Solo quien administra Reservanza' })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewBusinessDto,
  ) {
    return this.reviews.review(id, dto);
  }

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Busca negocios activos, todos o los de una ciudad',
  })
  @ApiResponse({ status: 200, description: 'Lista de negocios activos' })
  search(@Query() query: SearchBusinessesQueryDto) {
    return this.businessesService.findAllPublic(query.cityCode);
  }

  @Panel()
  @Get('me')
  @ApiOperation({
    summary: 'Lista los negocios que maneja el usuario, como dueño o encargado',
  })
  @ApiResponse({ status: 200, description: 'Lista de negocios' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({ status: 403, description: 'El usuario no maneja negocios' })
  findMine(@CurrentUser() user: JwtPayload) {
    return this.businessesService.findAllManaged(user.sub);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un negocio activo por id (vista pública)' })
  @ApiResponse({ status: 200, description: 'Datos públicos del negocio' })
  @ApiResponse({
    status: 404,
    description: 'Negocio no encontrado o no activo',
  })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.businessesService.findProfile(id);
  }

  @Panel()
  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un negocio que maneja el usuario' })
  @ApiResponse({ status: 200, description: 'Negocio actualizado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El negocio no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businessesService.update(id, user.sub, dto);
  }

  @OwnerOnly()
  @Post(':id/publish')
  @ApiOperation({ summary: 'Envía otra vez a revisión un negocio propio' })
  @ApiResponse({ status: 201, description: 'Negocio en revisión' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El negocio no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  async requestReview(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const business = await this.businessesService.requestReview(id, user.sub);
    if (business.status === BusinessStatus.PENDING) {
      void this.reviews.announce(business);
    }
    return business;
  }

  @OwnerOnly()
  @Delete(':id')
  @ApiOperation({ summary: 'Elimina (soft delete) un negocio propio' })
  @ApiResponse({ status: 200, description: 'Negocio eliminado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El negocio no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Negocio no encontrado' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.businessesService.remove(id, user.sub);
  }
}
