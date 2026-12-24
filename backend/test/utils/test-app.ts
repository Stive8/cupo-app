import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { BusinessReviewsService } from '../../src/businesses/business-reviews.service';
import { BusinessesService } from '../../src/businesses/businesses.service';
import { BusinessStatus } from '../../src/businesses/entities/business.entity';
import { configureApp } from '../../src/common/configure-app';

/** Casi todas las pruebas necesitan negocios ya aprobados por Reservanza. */
export async function createTestApp({
  approvesBusinesses = true,
} = {}): Promise<INestApplication> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  if (approvesBusinesses) {
    const service = app.get(BusinessesService);
    const create = service.create.bind(service);
    service.create = async (...args) => {
      const business = await create(...args);
      const status = BusinessStatus.ACTIVE;
      await app.get(BusinessReviewsService).review(business.id, { status });
      return { ...business, status };
    };
  }
  return app;
}
