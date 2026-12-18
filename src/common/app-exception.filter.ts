import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { AppError, NotFound, Validation } from '../errors/app-error';
import { mapPgError } from '../db/pg-error-mapper';

@Catch()
export class AppExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    let failure = error instanceof AppError ? error : mapPgError(error);
    if (error instanceof HttpException) {
      const status = error.getStatus();
      failure =
        status === 404
          ? new NotFound()
          : status === 400
            ? new Validation()
            : new AppError(status, 'HTTP_ERROR', error.message);
    }
    if (!failure) {
      Logger.error(error instanceof Error ? error.message : 'Unexpected failure');
      failure = new AppError(500, 'INTERNAL_ERROR', 'Internal server error');
    }
    const { status, code, message, details } = failure;
    host
      .switchToHttp()
      .getResponse()
      .status(status)
      .json({ error: { code, message, details } });
  }
}
