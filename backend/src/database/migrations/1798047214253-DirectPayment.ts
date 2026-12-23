import { MigrationInterface, QueryRunner } from "typeorm";

export class DirectPayment1798047214253 implements MigrationInterface {
    name = 'DirectPayment1798047214253'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "direct_payment" jsonb`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD "payment_reported_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TYPE "public"."booking_events_type_enum" ADD VALUE 'payment_reported'`);
        await queryRunner.query(`ALTER TYPE "public"."notifications_type_enum" ADD VALUE 'payment_reported'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."notifications_type_enum_old" AS ENUM('confirmation', 'reminder_24h', 'reminder_1h', 'cancellation', 'rescheduled')`);
        await queryRunner.query(`ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "public"."notifications_type_enum_old" USING "type"::"text"::"public"."notifications_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."notifications_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."notifications_type_enum_old" RENAME TO "notifications_type_enum"`);
        await queryRunner.query(`CREATE TYPE "public"."booking_events_type_enum_old" AS ENUM('created', 'paid', 'moved', 'phone_corrected', 'collected', 'collect_undone', 'no_show', 'no_show_undone', 'cancelled', 'refunded', 'refund_undone')`);
        await queryRunner.query(`ALTER TABLE "booking_events" ALTER COLUMN "type" TYPE "public"."booking_events_type_enum_old" USING "type"::"text"::"public"."booking_events_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."booking_events_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."booking_events_type_enum_old" RENAME TO "booking_events_type_enum"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "payment_reported_at"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "direct_payment"`);
    }

}
