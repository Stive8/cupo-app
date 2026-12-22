import { MigrationInterface, QueryRunner } from 'typeorm';

// Con `timestamp` sin zona, una misma hora significaba algo distinto según el
// reloj del servidor. Se convierte en el lugar para no perder datos.
// `created_at` y `deleted_at` los escribía la base de datos (zona de la sesión);
// el resto los escribía Node (zona de esta máquina).
const DB_WRITTEN = [
  ['users', 'created_at'],
  ['users', 'deleted_at'],
  ['businesses', 'created_at'],
  ['businesses', 'deleted_at'],
  ['services', 'deleted_at'],
  ['bookings', 'created_at'],
  ['payments', 'created_at'],
];
const NODE_WRITTEN = [
  ['availability_slots', 'start_time'],
  ['availability_slots', 'end_time'],
  ['bookings', 'cancelled_at'],
  ['notifications', 'scheduled_at'],
  ['notifications', 'sent_at'],
];
const NODE_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

async function changeType(
  queryRunner: QueryRunner,
  type: string,
): Promise<void> {
  for (const [table, column] of DB_WRITTEN) {
    await queryRunner.query(
      `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE ${type}`,
    );
  }
  for (const [table, column] of NODE_WRITTEN) {
    await queryRunner.query(
      `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE ${type} USING "${column}" AT TIME ZONE '${NODE_TIME_ZONE}'`,
    );
  }
}

/** Recrea un enum sin un valor; las filas que lo usaban pasan al equivalente anterior. */
async function removeEnumValue(
  queryRunner: QueryRunner,
  table: string,
  value: string,
  replacement: string,
  remaining: string[],
): Promise<void> {
  const type = `${table}_status_enum`;
  await queryRunner.query(
    `UPDATE "${table}" SET "status" = '${replacement}' WHERE "status" = '${value}'`,
  );
  await queryRunner.query(
    `ALTER TABLE "${table}" ALTER COLUMN "status" DROP DEFAULT`,
  );
  await queryRunner.query(
    `ALTER TYPE "public"."${type}" RENAME TO "${type}_old"`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."${type}" AS ENUM(${remaining.map((v) => `'${v}'`).join(', ')})`,
  );
  await queryRunner.query(
    `ALTER TABLE "${table}" ALTER COLUMN "status" TYPE "public"."${type}" USING "status"::text::"public"."${type}"`,
  );
  await queryRunner.query(
    `ALTER TABLE "${table}" ALTER COLUMN "status" SET DEFAULT 'pending'`,
  );
  await queryRunner.query(`DROP TYPE "public"."${type}_old"`);
}

export class HardenBookingLogic1797968911525 implements MigrationInterface {
  name = 'HardenBookingLogic1797968911525';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await changeType(queryRunner, 'TIMESTAMP WITH TIME ZONE');
    await queryRunner.query(
      `ALTER TABLE "availability_slots" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."bookings_cancellation_reason_enum" AS ENUM('customer', 'business', 'expired', 'payment_rejected')`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD "cancellation_reason" "public"."bookings_cancellation_reason_enum"`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."payments_status_enum" ADD VALUE 'refund_pending' BEFORE 'refunded'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_status_enum" ADD VALUE 'cancelled'`,
    );
    // Correos en minúscula, salvo que ya exista otra cuenta con ese mismo correo.
    await queryRunner.query(
      `UPDATE "users" u SET "email" = lower(u."email") WHERE u."email" <> lower(u."email")
       AND NOT EXISTS (SELECT 1 FROM "users" o WHERE o."id" <> u."id" AND lower(o."email") = lower(u."email"))`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "phone" = '+57' || "phone" WHERE "phone" ~ '^3[0-9]{9}$'`,
    );
  }

  // Los correos y teléfonos normalizados se conservan: siguen siendo válidos.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await removeEnumValue(queryRunner, 'notifications', 'cancelled', 'failed', [
      'pending',
      'sent',
      'failed',
    ]);
    await removeEnumValue(
      queryRunner,
      'payments',
      'refund_pending',
      'approved',
      ['pending', 'approved', 'rejected', 'refunded'],
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP COLUMN "cancellation_reason"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."bookings_cancellation_reason_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "availability_slots" DROP COLUMN "deleted_at"`,
    );
    await changeType(queryRunner, 'TIMESTAMP');
  }
}
