import { MigrationInterface, QueryRunner } from 'typeorm';

/** Agenda por persona: qué servicios hace, qué días descansa y sus propios cierres. */
export class StaffAgendas1798030294736 implements MigrationInterface {
  name = 'StaffAgendas1798030294736';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "staff_members" ADD "service_ids" uuid array`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" ADD "days_off" integer array NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ADD "staff_member_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" DROP CONSTRAINT "FK_882e7df8a080435c41a44bd1c2a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ALTER COLUMN "service_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ADD CONSTRAINT "CK_closures_one_resource" CHECK (num_nonnulls("service_id", "staff_member_id") = 1)`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ADD CONSTRAINT "FK_882e7df8a080435c41a44bd1c2a" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ADD CONSTRAINT "FK_f9cd4aa5b15cb5590279426a2ed" FOREIGN KEY ("staff_member_id") REFERENCES "staff_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Antes todo cierre era de una cancha: los de una persona no tienen a dónde ir.
    await queryRunner.query(
      `DELETE FROM "closures" WHERE "service_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" DROP CONSTRAINT "FK_f9cd4aa5b15cb5590279426a2ed"`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" DROP CONSTRAINT "FK_882e7df8a080435c41a44bd1c2a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" DROP CONSTRAINT "CK_closures_one_resource"`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ALTER COLUMN "service_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" ADD CONSTRAINT "FK_882e7df8a080435c41a44bd1c2a" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "closures" DROP COLUMN "staff_member_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" DROP COLUMN "deleted_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" DROP COLUMN "days_off"`,
    );
    await queryRunner.query(
      `ALTER TABLE "staff_members" DROP COLUMN "service_ids"`,
    );
  }
}
