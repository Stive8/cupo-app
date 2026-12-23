import { MigrationInterface, QueryRunner } from "typeorm";

export class BookingHistory1798042906201 implements MigrationInterface {
    name = 'BookingHistory1798042906201'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."booking_events_type_enum" AS ENUM('created', 'paid', 'moved', 'phone_corrected', 'collected', 'collect_undone', 'no_show', 'no_show_undone', 'cancelled', 'refunded', 'refund_undone')`);
        await queryRunner.query(`CREATE TYPE "public"."booking_events_actor_enum" AS ENUM('customer', 'business', 'system')`);
        await queryRunner.query(`CREATE TABLE "booking_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "booking_id" uuid NOT NULL, "type" "public"."booking_events_type_enum" NOT NULL, "actor" "public"."booking_events_actor_enum" NOT NULL, "user_id" uuid, "details" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_bb7037dff63ec344eba13da5d0b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_booking_events_booking" ON "booking_events"  ("booking_id", "created_at") `);
        await queryRunner.query(`CREATE TYPE "public"."bookings_source_enum" AS ENUM('marketplace', 'link', 'business')`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD "source" "public"."bookings_source_enum"`);
        await queryRunner.query(`ALTER TABLE "booking_events" ADD CONSTRAINT "FK_f71c073e8e26aca6917ea146c80" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "booking_events" ADD CONSTRAINT "FK_6e46720735f42a433d020b6eafb" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "booking_events" DROP CONSTRAINT "FK_6e46720735f42a433d020b6eafb"`);
        await queryRunner.query(`ALTER TABLE "booking_events" DROP CONSTRAINT "FK_f71c073e8e26aca6917ea146c80"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "source"`);
        await queryRunner.query(`DROP TYPE "public"."bookings_source_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_booking_events_booking"`);
        await queryRunner.query(`DROP TABLE "booking_events"`);
        await queryRunner.query(`DROP TYPE "public"."booking_events_actor_enum"`);
        await queryRunner.query(`DROP TYPE "public"."booking_events_type_enum"`);
    }

}
