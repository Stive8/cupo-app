import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { HealthService } from './health.service';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  // Responde con @Res() en formato plano (sin el wrapper {success,data,timestamp})
  // a propósito: los checks de infraestructura (Docker HEALTHCHECK, k8s probes,
  // uptime monitors) leen el status code y el body directamente, no un envelope
  // de aplicación. Esto también permite devolver 503 real cuando la DB falla,
  // cosa que el HttpExceptionFilter global no soporta manteniendo el shape pedido.
  @Get()
  @ApiOperation({
    summary: 'Estado del servicio y conectividad a la base de datos',
  })
  @ApiResponse({
    status: 200,
    description: 'El servicio y la base de datos están operativos',
  })
  @ApiResponse({
    status: 503,
    description: 'El servicio está arriba pero la base de datos no responde',
  })
  async check(@Res() res: Response): Promise<void> {
    const result = await this.healthService.check();
    const httpStatus =
      result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    res.status(httpStatus).json(result);
  }
}
