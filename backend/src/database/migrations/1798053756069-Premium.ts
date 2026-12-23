import { MigrationInterface, QueryRunner } from "typeorm";

export class Premium1798053756069 implements MigrationInterface {
    name = 'Premium1798053756069'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."premium_grants_kind_enum" AS ENUM('trial', 'paid', 'founder', 'courtesy')`);
        await queryRunner.query(`CREATE TABLE "premium_grants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "business_id" uuid NOT NULL, "kind" "public"."premium_grants_kind_enum" NOT NULL, "starts_at" TIMESTAMP WITH TIME ZONE NOT NULL, "ends_at" TIMESTAMP WITH TIME ZONE NOT NULL, "amount_cents" integer NOT NULL DEFAULT '0', "created_by" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_29563c363c7b7a3420c978a7c9a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_premium_grants_business_end" ON "premium_grants"  ("business_id", "ends_at") `);
        await queryRunner.query(`ALTER TABLE "staff_members" ADD "share_percentage" integer`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD "series_id" uuid`);
        await queryRunner.query(`ALTER TABLE "premium_grants" ADD CONSTRAINT "FK_ec477e804d138f7e55a36bf585a" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "premium_grants" ADD CONSTRAINT "FK_a06fc565f0aefd0de583a9c362c" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "premium_grants" DROP CONSTRAINT "FK_a06fc565f0aefd0de583a9c362c"`);
        await queryRunner.query(`ALTER TABLE "premium_grants" DROP CONSTRAINT "FK_ec477e804d138f7e55a36bf585a"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "series_id"`);
        await queryRunner.query(`ALTER TABLE "staff_members" DROP COLUMN "share_percentage"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_premium_grants_business_end"`);
        await queryRunner.query(`DROP TABLE "premium_grants"`);
        await queryRunner.query(`DROP TYPE "public"."premium_grants_kind_enum"`);
    }

}
