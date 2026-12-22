import { MigrationInterface, QueryRunner } from 'typeorm';

// AddNotificationRetryFields creó `next_retry_at` sin zona horaria, igual que las
// demás fechas que HardenBookingLogic convirtió. La escribía Node.
const NODE_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

export class NotificationRetryTimestamptz1797968911526 implements MigrationInterface {
  name = 'NotificationRetryTimestamptz1797968911526';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ya existe, salvo que se haya revertido HardenBookingLogic y se vuelva a aplicar.
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_status_enum" ADD VALUE IF NOT EXISTS 'failed_permanent'`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "next_retry_at" TYPE TIMESTAMP WITH TIME ZONE USING "next_retry_at" AT TIME ZONE '${NODE_TIME_ZONE}'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // El down de HardenBookingLogic recrea el enum sin 'failed_permanent'.
    await queryRunner.query(
      `UPDATE "notifications" SET "status" = 'failed' WHERE "status" = 'failed_permanent'`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "next_retry_at" TYPE TIMESTAMP USING "next_retry_at" AT TIME ZONE '${NODE_TIME_ZONE}'`,
    );
  }
}
