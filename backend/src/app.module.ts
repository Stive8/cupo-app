import { join } from 'path';
import { Module, Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { BusinessesModule } from './businesses/businesses.module';
import { ServicesModule } from './services/services.module';
import { AgendaModule } from './agenda/agenda.module';
import { AccountsModule } from './accounts/accounts.module';
import { StaffModule } from './staff/staff.module';
import { TeamModule } from './team/team.module';
import { CitiesController } from './cities/cities.controller';
import { PremiumModule } from './premium/premium.module';
import { BookingsModule } from './bookings/bookings.module';
import { PaymentsModule } from './payments/payments.module';
import { NotificationsModule } from './notifications/notifications.module';
import { databaseConnection } from './database/connection';
import { HealthModule } from './health/health.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { ClientThrottlerGuard } from './common/guards/client-throttler.guard';
import { RolesGuard } from './common/guards/roles.guard';

const guardProviders: Provider[] = [
  { provide: APP_GUARD, useClass: JwtAuthGuard },
  { provide: APP_GUARD, useClass: RolesGuard },
];
// El rate limiting se desactiva en e2e: los tests registran muchos usuarios
// en pocos segundos y no representan un intento de fuerza bruta real.
if (process.env.NODE_ENV !== 'test') {
  guardProviders.unshift({
    provide: APP_GUARD,
    useClass: ClientThrottlerGuard,
  });
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: process.env.NODE_ENV === 'test' ? '.env.test' : '.env',
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      errorMessage:
        'Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a probar',
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        // ConfigModule ya cargó el .env en process.env.
        ...databaseConnection(process.env),
        synchronize: false,
        // Mejor un error a tiempo que una pantalla cargando para siempre.
        connectTimeoutMS: 10_000,
        entities: [join(__dirname, '**', '*.entity.{ts,js}')],
      }),
    }),
    AuthModule,
    UsersModule,
    BusinessesModule,
    ServicesModule,
    AgendaModule,
    StaffModule,
    AccountsModule,
    TeamModule,
    PremiumModule,
    BookingsModule,
    PaymentsModule,
    NotificationsModule,
    HealthModule,
  ],
  controllers: [AppController, CitiesController],
  providers: [AppService, ...guardProviders],
})
export class AppModule {}
