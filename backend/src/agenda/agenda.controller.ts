import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SearchBusinessesQueryDto } from '../businesses/dto/search-businesses-query.dto';
import { Panel } from '../common/decorators/panel.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AgendaService } from './agenda.service';
import {
  AvailabilityQueryDto,
  ClosureDto,
  DayQueryDto,
} from './dto/agenda.dto';

@ApiTags('agenda')
@Controller('agenda')
export class AgendaController {
  constructor(private readonly agendaService: AgendaService) {}

  @Public()
  @Get('next')
  @ApiOperation({
    summary: 'Primeras horas libres de hoy o mañana en cada negocio publicado',
  })
  getNextFree(@Query() query: SearchBusinessesQueryDto) {
    return this.agendaService.getNextFree(query.cityCode);
  }

  @Public()
  @Get(':businessId/free')
  @ApiOperation({ summary: 'Turnos libres de un negocio publicado' })
  getFreeTurns(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: AvailabilityQueryDto,
  ) {
    return this.agendaService.getFreeTurns(businessId, query);
  }

  @Panel()
  @Get(':businessId')
  @ApiOperation({
    summary: 'Turnos sin reserva de un día: libres, cerrados y pasados',
  })
  getDay(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: DayQueryDto,
  ) {
    return this.agendaService.getDay(businessId, user.sub, query.day);
  }

  @Panel()
  @Post(':businessId/close')
  @ApiOperation({ summary: 'Cierra un rato en una cancha o en todas' })
  close(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: ClosureDto,
  ) {
    return this.agendaService.close(businessId, user.sub, dto);
  }

  @Panel()
  @Post(':businessId/open')
  @ApiOperation({ summary: 'Vuelve a abrir un rato cerrado' })
  open(
    @CurrentUser() user: JwtPayload,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: ClosureDto,
  ) {
    return this.agendaService.open(businessId, user.sub, dto);
  }
}
