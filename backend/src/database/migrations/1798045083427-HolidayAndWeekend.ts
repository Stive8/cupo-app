import { MigrationInterface, QueryRunner } from "typeorm";

export class HolidayAndWeekend1798045083427 implements MigrationInterface {
    name = 'HolidayAndWeekend1798045083427'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "has_holiday_hours" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "businesses" ADD "holiday_hours" jsonb`);
        await queryRunner.query(`ALTER TABLE "services" ADD "weekend_price_cents" integer`);
        await queryRunner.query(`ALTER TABLE "services" ADD "weekend_night_price_cents" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "services" DROP COLUMN "weekend_night_price_cents"`);
        await queryRunner.query(`ALTER TABLE "services" DROP COLUMN "weekend_price_cents"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "holiday_hours"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "has_holiday_hours"`);
    }

}
