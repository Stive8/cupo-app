import { MigrationInterface, QueryRunner } from "typeorm";

export class BusinessReview1798061529200 implements MigrationInterface {
    name = 'BusinessReview1798061529200'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "reviewed_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "businesses" ADD "review_note" character varying(300)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "review_note"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "reviewed_at"`);
    }

}
