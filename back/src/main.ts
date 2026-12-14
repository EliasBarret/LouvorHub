import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, bodyParser: false });
  const logger = new Logger('Bootstrap');
  // O resultado da detecção de acordes (linha do tempo + batidas) passa de 100kb em músicas longas.
  // Registrado antes do parser global, que ignora corpos já lidos.
  app.use('/api/acordes/webhook', json({ limit: '1mb' }));
  app.use(json({ limit: '100kb' }));
  app.use(urlencoded({ extended: true, limit: '100kb' }));

  // CORS
  const origins = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()) ?? [
    'http://localhost:4200',
  ];
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Swagger (apenas em desenvolvimento)
  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('LouvorHub API')
      .setDescription('API completa para gestão de louvor e música de igrejas')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
    logger.log(`📚 Swagger disponível em http://localhost:${process.env.PORT ?? 3000}/api/docs`);
  }

  const port = process.env.PORT ?? 3000;
  // '::' atende IPv6 e IPv4. A rede privada do Railway usa IPv6: é por ela que chega o callback
  // do audio-worker (`/api/acordes/webhook`); com '0.0.0.0' essa conexão seria recusada.
  await app.listen(port, '::');
  logger.log(`🚀 LouvorHub API rodando na porta ${port} (IPv4 e IPv6)`);
}
bootstrap();

