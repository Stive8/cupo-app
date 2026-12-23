import { MigrationInterface, QueryRunner } from "typeorm";

export class BookingExpiry1798061132754 implements MigrationInterface {
    name = 'BookingExpiry1798061132754'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "bookings" ADD "expires_at" TIMESTAMP WITH TIME ZONE`);
        // Las que estén por pagar en este momento: las de anticipo directo pasan a
        // la espera nueva, y las que ya se habían avisado siguen sin vencer.
        await queryRunner.query(`INSERT INTO "payments" ("booking_id", "provider", "reference", "amount_cents", "status")
            SELECT b."id", 'direct', uuid_generate_v4(), b."deposit_cents", 'pending'
            FROM "bookings" b JOIN "businesses" n ON n."id" = b."business_id"
            WHERE b."status" = 'pending' AND b."payment_reported_at" IS NULL AND n."direct_payment" IS NOT NULL`);
        await queryRunner.query(`UPDATE "bookings" b SET "expires_at" = CASE
                WHEN EXISTS (SELECT 1 FROM "payments" p WHERE p."booking_id" = b."id" AND p."provider" = 'direct')
                THEN LEAST(b."created_at" + interval '12 hours', GREATEST(b."start_time", b."created_at" + interval '15 minutes'))
                ELSE b."created_at" + interval '15 minutes' END
            WHERE b."status" = 'pending' AND b."payment_reported_at" IS NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "expires_at"`);
    }

}
