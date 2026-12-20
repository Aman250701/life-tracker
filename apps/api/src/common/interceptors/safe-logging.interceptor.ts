import { randomUUID } from 'node:crypto';
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

/**
 * Logs request metadata ONLY. Request bodies, response bodies, query strings,
 * and authorization headers are intentionally excluded to uphold zero-knowledge
 * and credential-hygiene guarantees.
 */
@Injectable()
export class SafeLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const incomingId = request.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.length > 0
        ? incomingId.slice(0, 64)
        : randomUUID();
    response.setHeader('x-request-id', requestId);

    const start = Date.now();
    const method = request.method;
    const route = request.path;

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - start;
          this.logger.log(
            JSON.stringify({
              requestId,
              method,
              route,
              status: response.statusCode,
              durationMs,
            }),
          );
        },
        error: () => {
          const durationMs = Date.now() - start;
          this.logger.warn(
            JSON.stringify({
              requestId,
              method,
              route,
              status: response.statusCode,
              durationMs,
            }),
          );
        },
      }),
    );
  }
}
