import { MigrationInterface, QueryRunner } from 'typeorm';

export class PasswordReset1797997467896 implements MigrationInterface {
  name = 'PasswordReset1797997467896';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "password_codes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "code_hash" character varying(64) NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "attempts" integer NOT NULL DEFAULT '0', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "email" character varying NOT NULL, CONSTRAINT "PK_a23a9ac02cd22fba4629857d57a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_password_codes_email_created" ON "password_codes"  ("email", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD "password_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "password_changed_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_password_codes_email_created"`,
    );
    await queryRunner.query(`DROP TABLE "password_codes"`);
  }
}
