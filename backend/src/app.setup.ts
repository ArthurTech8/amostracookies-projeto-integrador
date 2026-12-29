import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { ExpressAdapter } from '@nestjs/platform-express';

/** Configuração comum à aplicação e aos testes e2e. */
export function setupApp(app: INestApplication): void {
  // Um proxy na frente da API (Caddy na VPS, Nginx no Docker local): usa o IP real do cliente.
  (app.getHttpAdapter() as ExpressAdapter).set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
}
