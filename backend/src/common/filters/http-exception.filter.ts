import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

const SENSITIVE_PATTERN =
  /(password|passwd|pwd|secret|token|authorization|cookie|session|gsign_session|__Host-gsign_session|aadhaar|uidai|api[_-]?key|otp|bearer\s+[A-Za-z0-9._-]+)=?([^&\s,;]+)/gi;

function sanitizeForLog(value: string): string {
  return value
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(SENSITIVE_PATTERN, (_match, key) => `${key}=[REDACTED]`)
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID]');
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    let publicMessage = 'Internal server error';
    let error = 'Internal Server Error';
    let internalDetail = 'Internal server error';

    if ((status < 500 || status === HttpStatus.SERVICE_UNAVAILABLE) && exception instanceof HttpException) {
      if (typeof exceptionResponse === 'string') {
        publicMessage = exceptionResponse;
      } else if (
        exceptionResponse &&
        typeof exceptionResponse === 'object' &&
        'message' in exceptionResponse
      ) {
        const msg = (exceptionResponse as any).message;
        publicMessage = Array.isArray(msg) ? msg.join('; ') : String(msg);
        error = (exceptionResponse as any).error || (status === HttpStatus.SERVICE_UNAVAILABLE ? 'Service Unavailable' : error);
      } else {
        publicMessage = exception.message;
      }
      if (status === HttpStatus.SERVICE_UNAVAILABLE && error === 'Internal Server Error') {
        error = 'Service Unavailable';
      }
      internalDetail = publicMessage;
    } else {
      publicMessage = 'Internal server error';
      error = 'Internal Server Error';
      if (typeof exceptionResponse === 'string') {
        internalDetail = exceptionResponse;
      } else if (
        exceptionResponse &&
        typeof exceptionResponse === 'object' &&
        'message' in exceptionResponse
      ) {
        const msg = (exceptionResponse as any).message;
        internalDetail = Array.isArray(msg) ? msg.join('; ') : String(msg);
      } else if (exception instanceof Error) {
        internalDetail = exception.message;
      } else {
        internalDetail = String(exception);
      }
    }

    const safeUrl = sanitizeForLog(request.url || '');
    const safeDetail = sanitizeForLog(internalDetail);

    if (status >= 500) {
      const safeStack =
        exception instanceof Error && exception.stack
          ? sanitizeForLog(exception.stack)
          : undefined;
      this.logger.error(
        `[${request.method}] ${safeUrl} - Status: ${status} - Error: ${safeDetail}`,
        safeStack,
      );
    } else {
      this.logger.warn(`[${request.method}] ${safeUrl} - Status: ${status} - ${safeDetail}`);
    }

    response.status(status).json({
      statusCode: status,
      error,
      message: publicMessage,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
