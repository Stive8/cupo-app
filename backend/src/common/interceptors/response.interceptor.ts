import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';

export interface ApiResponse<T> {
  success: true;
  data: T;
  message?: string;
  timestamp: string;
}

@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<
  T,
  ApiResponse<T> | T
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiResponse<T> | T> {
    return next.handle().pipe(
      map((data: T) => {
        // Las fotos van como archivo, no dentro de un JSON.
        if (data instanceof StreamableFile) return data;
        return {
          success: true,
          data: data ?? (null as T),
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
