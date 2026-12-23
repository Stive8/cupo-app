import { MigrationInterface, QueryRunner } from 'typeorm';

/** Reservar con nombre y celular, sin cuenta, y entrar con un código al celular. */
export class GuestBookings1797990085409 implements MigrationInterface {
  name = 'GuestBookings1797990085409';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "phone_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "phone" character varying(20) NOT NULL, "code_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_3d02150851be575a20caeba5870" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_phone_codes_phone_created" ON "phone_codes"  ("phone", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "phone_verified_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD "by_business" boolean NOT NULL DEFAULT false`,
    );
    // Hasta ahora, sin cuenta solo reservaba el negocio.
    await queryRunner.query(
      `UPDATE "bookings" SET "by_business" = true WHERE "user_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_verified_phone" ON "users"  ("phone") WHERE "phone_verified_at" IS NOT NULL AND "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bookings_customer_phone" ON "bookings"  ("customer_phone") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bookings_customer_phone"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_users_verified_phone"`);
    // Quien entró con su celular no tiene correo ni contraseña: queda sin poder entrar.
    await queryRunner.query(
      `UPDATE "users" SET "email" = "id" || '@sin-correo.invalid', "password_hash" = '' WHERE "email" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "password_hash" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "by_business"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "phone_verified_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_phone_codes_phone_created"`,
    );
    await queryRunner.query(`DROP TABLE "phone_codes"`);
  }
}
