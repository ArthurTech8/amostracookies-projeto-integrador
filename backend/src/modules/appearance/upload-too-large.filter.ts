import { ArgumentsHost, Catch, ExceptionFilter, PayloadTooLargeException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { imageTooLargeMessage } from './appearance-image';
import { AppearanceImageType } from './entities/appearance-options.enum';

/** O corte do upload responde "File too large"; aqui a mensagem sai em português e com o limite. */
@Catch(PayloadTooLargeException)
export class UploadTooLargeFilter implements ExceptionFilter {
  catch(exception: PayloadTooLargeException, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const type =
      http.getRequest<Request>().params.type === 'logo'
        ? AppearanceImageType.Logo
        : AppearanceImageType.Cover;
    const statusCode = exception.getStatus();
    http
      .getResponse<Response>()
      .status(statusCode)
      .json({ statusCode, message: imageTooLargeMessage(type), error: 'Payload Too Large' });
  }
}
