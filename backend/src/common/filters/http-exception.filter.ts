import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

const RETRY = 'Algo falló de nuestro lado. Intenta de nuevo en un momento';

/** Para los errores que Nest y Express escriben en inglés. */
const DEFAULTS: Record<number, string> = {
  400: 'Hay un dato que no es válido. Revísalo y vuelve a intentar',
  401: 'Inicia sesión para continuar',
  403: 'No tienes permiso para hacer esto',
  404: 'No encontramos lo que buscas',
  413: 'Lo que enviaste pesa demasiado',
  429: 'Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a probar',
};

const FROM_FRAMEWORK = [
  /^Unauthorized$/,
  /^Forbidden resource$/,
  /^Cannot [A-Z]+ /,
  /^Validation failed/,
  /^Failed to decode param/,
  /^File too large$/,
  /^Unexpected (field|end)/,
  /JSON/,
];

/** Las clases de error de PostgreSQL que tienen una explicación útil. */
const databaseStatus = (error: QueryFailedError): number => {
  const { code = '' } = error.driverError as { code?: string };
  // 22: un valor que no se puede guardar, como un carácter nulo.
  if (code.startsWith('22')) return HttpStatus.BAD_REQUEST;
  // 40: dos operaciones chocaron; la base de datos deshizo una completa.
  if (code.startsWith('40')) return HttpStatus.SERVICE_UNAVAILABLE;
  return HttpStatus.INTERNAL_SERVER_ERROR;
};

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  if (exception instanceof QueryFailedError) return databaseStatus(exception);
  // Lo que rechaza Express antes de llegar a Nest, como un envío muy pesado.
  const { status } = (exception ?? {}) as { status?: unknown };
  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : HttpStatus.INTERNAL_SERVER_ERROR;
}

function messageOf(exception: unknown, status: number): string | string[] {
  const fallback = DEFAULTS[status] ?? RETRY;
  if (!(exception instanceof HttpException)) return fallback;
  const response = exception.getResponse();
  const message =
    typeof response === 'string'
      ? response
      : (response as { message?: string | string[] }).message;
  if (!message?.length) return fallback;
  return typeof message === 'string' &&
    FROM_FRAMEWORK.some((pattern) => pattern.test(message))
    ? fallback
    : message;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    const status = statusOf(exception);

    if (status >= 500 && !(exception instanceof HttpException)) {
      this.logger.error(
        exception instanceof Error ? exception.stack : exception,
      );
    }

    response.status(status).json({
      success: false,
      data: null,
      message: messageOf(exception, status),
      timestamp: new Date().toISOString(),
    });
  }
}
