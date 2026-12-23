import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CITIES } from './cities';

@ApiTags('cities')
@Controller('cities')
export class CitiesController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'Lista los municipios de Colombia (DANE)' })
  findAll() {
    return CITIES;
  }
}
