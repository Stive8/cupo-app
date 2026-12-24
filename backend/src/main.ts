import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './common/configure-app';

async function bootstrap() {
  // Meta firma sus avisos de WhatsApp sobre el texto original.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  configureApp(app);

  // Swagger solo se expone en desarrollo, no en la prueba publicada ni en producción: es la superficie completa de
  // endpoints y DTOs de un marketplace con flujos de pago, no algo para publicar
  // sin autenticación en un ambiente real.
  if ((process.env.NODE_ENV ?? 'development') === 'development') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Reservanza API')
      .setDescription(
        'API del backend de Reservanza — marketplace de reservas (MVP canchas deportivas)',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
