import { MigrationInterface, QueryRunner } from 'typeorm';

export class BusinessPhone1797992850125 implements MigrationInterface {
  name = 'BusinessPhone1797992850125';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD "phone" character varying(20)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "phone"`);
  }
}
