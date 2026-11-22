import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();
    const req = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Unexpected server error';
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as Record<string, unknown>;
      if (typeof body === 'string') {
        message = body;
      } else {
        code = (body.code as string) || (body.error as string) || code;
        message = (body.message as string) || (Array.isArray(body.message) ? (body.message as string[]).join('; ') : message);
        details = body.details;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      message = exception.message;
    }

    res.status(status).json({
      ok: false,
      error: { code, message, details },
      path: req.path,
      ts: new Date().toISOString(),
    });
  }
}
