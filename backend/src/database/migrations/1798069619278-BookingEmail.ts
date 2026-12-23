import { MigrationInterface, QueryRunner } from 'typeorm';

export class BookingEmail1798069619278 implements MigrationInterface {
  name = 'BookingEmail1798069619278';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "email_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "email" character varying NOT NULL, CONSTRAINT "PK_6ed15013da989317f69306da6e3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_email_codes_email_created" ON "email_codes"  ("email", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "booking_email" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD "customer_email" character varying`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."booking_events_type_enum" ADD VALUE 'email_corrected'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_booking_email" ON "users"  ("booking_email") WHERE "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bookings_customer_email" ON "bookings"  ("customer_email") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bookings_customer_email"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_users_booking_email"`);
    // El tipo anterior no tiene ese valor; lo más parecido es el celular corregido.
    await queryRunner.query(
      `UPDATE "booking_events" SET "type" = 'phone_corrected' WHERE "type" = 'email_corrected'`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."booking_events_type_enum_old" AS ENUM('created', 'paid', 'moved', 'phone_corrected', 'collected', 'collect_undone', 'no_show', 'no_show_undone', 'cancelled', 'refunded', 'refund_undone', 'payment_reported')`,
    );
    await queryRunner.query(
      `ALTER TABLE "booking_events" ALTER COLUMN "type" TYPE "public"."booking_events_type_enum_old" USING "type"::"text"::"public"."booking_events_type_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."booking_events_type_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."booking_events_type_enum_old" RENAME TO "booking_events_type_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP COLUMN "customer_email"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "booking_email"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_email_codes_email_created"`,
    );
    await queryRunner.query(`DROP TABLE "email_codes"`);
  }
}
