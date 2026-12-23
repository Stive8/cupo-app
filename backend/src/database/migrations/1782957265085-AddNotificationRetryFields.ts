import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNotificationRetryFields1782957265085 implements MigrationInterface {
  name = 'AddNotificationRetryFields1782957265085';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD "retry_count" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD "next_retry_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_status_enum" ADD VALUE 'failed_permanent'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "notifications" SET "status" = 'failed' WHERE "status"::text = 'failed_permanent'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_status_enum_old" AS ENUM('pending', 'sent', 'failed')`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "status" TYPE "public"."notifications_status_enum_old" USING "status"::"text"::"public"."notifications_status_enum_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "status" SET DEFAULT 'pending'`,
    );
    await queryRunner.query(`DROP TYPE "public"."notifications_status_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_status_enum_old" RENAME TO "notifications_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN "next_retry_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN "retry_count"`,
    );
  }
}
