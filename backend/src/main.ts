import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

let cachedServer: any;

export async function createNestServer(): Promise<any> {
  if (cachedServer) {
    return cachedServer;
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  if (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true' || Boolean(process.env.VERCEL)) {
    app.set('trust proxy', 1);
  }
  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { limit: '5mb', extended: true });

  // 1. Security Headers with Helmet
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          scriptSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      frameguard: { action: 'deny' },
      hidePoweredBy: true,
      hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    })
  );

  // 2. Cookie Parser for __Host-gsign_session & gsign_session
  app.use(cookieParser());

  // 3. CORS Configuration
  const corsOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map(s => s.trim())
    : process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
      ? ['https://www.gsign.in', 'https://gsign.in']
      : ['http://localhost:5173', 'http://localhost:4173'];

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Session-ID'],
  });

  // 3.5 Defense-in-depth CSRF Origin verification for cookie-authenticated mutations
  const allowedOriginSet = new Set(corsOrigins);
  app.use((req: any, res: any, next: any) => {
    const method = String(req.method || 'GET').toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const hasSessionCookie = Boolean(
        req.cookies?.gsign_session || req.cookies?.['__Host-gsign_session'],
      );
      const origin = req.headers.origin as string | undefined;
      if (hasSessionCookie && origin && !allowedOriginSet.has(origin)) {
        const forwardedHost = req.headers['x-forwarded-host'];
        const rawHost = Array.isArray(forwardedHost)
          ? forwardedHost[0]
          : typeof forwardedHost === 'string'
            ? forwardedHost.split(',')[0].trim()
            : req.headers.host;
        let isSameHost = false;
        if (rawHost) {
          try {
            isSameHost = new URL(origin).host.toLowerCase() === String(rawHost).trim().toLowerCase();
          } catch {
            isSameHost = false;
          }
        }
        if (!isSameHost) {
          res.status(403).json({
            statusCode: 403,
            message: 'Cross-origin state-changing request rejected by CSRF origin policy.',
          });
          return;
        }
      }
    }
    next();
  });

  // 4. Global API Prefix (api/v1)
  const rawPrefix = process.env.API_PREFIX || 'api/v1';
  const apiPrefix = rawPrefix.replace(/^\/+|\/+$/g, '');
  app.setGlobalPrefix(apiPrefix);

  // 5. Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    })
  );

  // 6. Global Exception Filter
  app.useGlobalFilters(new HttpExceptionFilter());

  // 7. Swagger / OpenAPI 3.0 Documentation (disabled in production and Vercel runtimes)
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    const config = new DocumentBuilder()
      .setTitle('GSIGN API')
      .setDescription(
        'Enterprise Digital Agreement Management & Electronic Signature Platform REST API — Milestone 1 Foundation'
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'Token',
          name: 'Session',
          description: 'Enter your 256-bit session token',
          in: 'header',
        },
        'bearer'
      )
      .addCookieAuth('gsign_session', {
        type: 'apiKey',
        in: 'cookie',
        name: 'gsign_session',
        description: 'HttpOnly Secure Session Cookie',
      })
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  try {
    await app.init();
  } catch (err) {
    console.error('[createNestServer] app.init() failed:', err);
    throw err;
  }
  cachedServer = app.getHttpAdapter().getInstance();
  return cachedServer;
}

export default async function handler(req: any, res: any) {
  try {
    const expressApp = await createNestServer();
    return expressApp(req, res);
  } catch (err: any) {
    console.error('[VercelHandler] Fatal error:', err?.stack || err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ statusCode: 500, message: 'Backend initialization failed', error: err?.message || 'Unknown error' }));
    }
  }
}

// CJS compatibility for Vercel functions
if (typeof module !== 'undefined' && module.exports) {
  module.exports = handler;
  module.exports.default = handler;
  module.exports.createNestServer = createNestServer;
}

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const expressApp = await createNestServer();
  const port = Number(process.env.PORT) || 3001;
  const rawPrefix = process.env.API_PREFIX || 'api/v1';
  const apiPrefix = rawPrefix.replace(/^\/+|\/+$/g, '');

  expressApp.listen(port, '0.0.0.0', () => {
    logger.log(`=======================================================`);
    logger.log(`  GSIGN Backend Service is running on: http://localhost:${port}/${apiPrefix}`);
    logger.log(`  Health Check URL: http://localhost:${port}/${apiPrefix}/health`);
    logger.log(`=======================================================`);
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch(err => {
    console.error('Fatal error during application bootstrap:', err);
    process.exit(1);
  });
}
