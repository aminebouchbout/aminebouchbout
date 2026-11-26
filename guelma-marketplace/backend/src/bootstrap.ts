import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  INestApplication,
  Logger,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { loadConfig } from './common/config';

/** Toutes les erreurs ont la forme { code, message, details? }. Jamais de pile d'appels. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreur');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body && 'code' in body) {
        res.status(status).json(body);
        return;
      }
      if (exception instanceof BadRequestException && typeof body === 'object' && body && 'message' in body) {
        const details = (body as { message: unknown }).message;
        res.status(status).json({ code: 'VALIDATION', message: 'Données invalides', details });
        return;
      }
      const code =
        status === HttpStatus.TOO_MANY_REQUESTS
          ? 'RATE_LIMIT'
          : status === HttpStatus.PAYLOAD_TOO_LARGE
            ? 'FILE_TOO_LARGE'
            : status === HttpStatus.NOT_FOUND
              ? 'NOT_FOUND'
              : 'HTTP_ERROR';
      res.status(status).json({ code, message: exception.message });
      return;
    }
    // Erreur inattendue : détail dans les logs (et Sentry en production), message neutre au client.
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    res.status(500).json({ code: 'INTERNAL', message: 'Erreur interne, réessayez plus tard' });
  }
}

export async function createApp(): Promise<INestApplication> {
  const config = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: config.env === 'test' ? ['error'] : ['log', 'warn', 'error'],
  });
  // Derrière un proxy (Nginx, load balancer) : vraie IP du client pour les limites et le journal.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.enableCors({
    origin: config.corsOrigins.length ? config.corsOrigins : false,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  });
  app.useBodyParser('json', { limit: '100kb' });
  // Images publiques (en production : CDN devant le stockage objet).
  // Seules ces images peuvent être chargées depuis un autre domaine ; l'API reste protégée.
  app.use('/media', (_req: unknown, res: Response, next: () => void) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    next();
  });
  app.use(
    '/media',
    express.static(`${config.storageDir}/public`, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }),
  );
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
