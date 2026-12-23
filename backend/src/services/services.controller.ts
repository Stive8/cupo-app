import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Panel } from '../common/decorators/panel.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { ServicesService } from './services.service';
import { CreateServiceDto } from './dto/create-service.dto';
import { UpdateServiceDto } from './dto/update-service.dto';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

@ApiTags('services')
@Controller('services')
export class ServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Panel()
  @Post()
  @ApiOperation({ summary: 'Crea un servicio para un negocio propio' })
  @ApiResponse({ status: 201, description: 'Servicio creado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El negocio no pertenece al usuario autenticado',
  })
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

  @Panel()
  @Post(':id/photo')
  @UseInterceptors(
    FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Sube o cambia la foto de una cancha' })
  setPhoto(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file) {
      throw new BadRequestException('Falta la foto');
    }
    return this.servicesService.setPhoto(id, user.sub, file.buffer);
  }

  @Public()
  @Get(':id/photo')
  @ApiOperation({ summary: 'Foto de una cancha' })
  async getPhoto(@Param('id', ParseUUIDPipe) id: string) {
    const { content, mimeType } = await this.servicesService.getPhoto(id);
    return new StreamableFile(content, { type: mimeType });
  }

  @Panel()
  @Patch(':id')
  @ApiOperation({ summary: 'Actualiza un servicio propio' })
  @ApiResponse({ status: 200, description: 'Servicio actualizado' })
  @ApiResponse({ status: 400, description: 'Body inválido (DTO)' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El servicio no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Servicio no encontrado' })
  update(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.servicesService.update(id, user.sub, dto);
  }

  @Panel()
  @Delete(':id')
  @ApiOperation({ summary: 'Elimina (soft delete) un servicio propio' })
  @ApiResponse({ status: 200, description: 'Servicio eliminado' })
  @ApiResponse({ status: 401, description: 'Falta o es inválido el JWT' })
  @ApiResponse({
    status: 403,
    description: 'El servicio no pertenece al usuario autenticado',
  })
  @ApiResponse({ status: 404, description: 'Servicio no encontrado' })
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.servicesService.remove(id, user.sub);
  }
}
