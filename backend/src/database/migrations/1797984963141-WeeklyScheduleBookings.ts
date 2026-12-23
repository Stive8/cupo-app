import { MigrationInterface, QueryRunner } from 'typeorm';
import { CITIES, plainText } from '../../cities/cities';

// Lunes a sábado de 6 a. m. a 11 p. m. y domingos de 7 a. m. a 8 p. m.: lo que
// propone el registro. Solo para negocios que nunca crearon horarios.
const DEFAULT_HOURS = JSON.stringify([
  { open: 420, close: 1200 },
  ...Array.from({ length: 6 }, () => ({ open: 360, close: 1380 })),
]);

const NEW_FOREIGN_KEYS = [
  ['expenses', 'FK_ef28e0814977f1c47575f0814c7', 'business_id', 'businesses'],
  ['closures', 'FK_539aa2936a97c910eef70817beb', 'business_id', 'businesses'],
  ['closures', 'FK_882e7df8a080435c41a44bd1c2a', 'service_id', 'services'],
  [
    'bookings',
    'FK_f41622fbee901b4297dd70aa0d4',
    'staff_member_id',
    'staff_members',
  ],
  [
    'service_photos',
    'FK_e1b76396b722f9f758e0973aa05',
    'service_id',
    'services',
  ],
  [
    'business_members',
    'FK_123f737f36b33e71fe0b3028fdc',
    'business_id',
    'businesses',
  ],
  ['business_members', 'FK_7a8eebc9f4792ffdc2d350643fe', 'user_id', 'users'],
];

/** Une cada ciudad escrita a mano con su municipio, si no hay duda de cuál es. */
async function normalizeCities(queryRunner: QueryRunner): Promise<void> {
  const written = (await queryRunner.query(
    `SELECT DISTINCT "city" FROM "businesses"`,
  )) as { city: string }[];
  for (const { city } of written) {
    const name = plainText(city)
      .replace(/,.*$/, '')
      .replace(/\s*d\.?\s*c\.?$/, '')
      .trim();
    const matches = CITIES.filter((c) => plainText(c.name) === name);
    if (matches.length !== 1) continue;
    await queryRunner.query(
      `UPDATE "businesses" SET "city" = $1, "city_code" = $2 WHERE "city" = $3`,
      [matches[0].name, matches[0].code, city],
    );
  }
}

/** Recrea un enum sin un valor; las filas que lo usaban pasan a otro. */
async function removeEnumValue(
  queryRunner: QueryRunner,
  { table, column }: { table: string; column: string },
  value: string,
  replacement: string,
  remaining: string[],
): Promise<void> {
  const type = `${table}_${column}_enum`;
  await queryRunner.query(
    `UPDATE "${table}" SET "${column}" = '${replacement}' WHERE "${column}" = '${value}'`,
  );
  await queryRunner.query(
    `ALTER TYPE "public"."${type}" RENAME TO "${type}_old"`,
  );
  await queryRunner.query(
    `CREATE TYPE "public"."${type}" AS ENUM(${remaining.map((v) => `'${v}'`).join(', ')})`,
  );
  await queryRunner.query(
    `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE "public"."${type}" USING "${column}"::text::"public"."${type}"`,
  );
  await queryRunner.query(`DROP TYPE "public"."${type}_old"`);
}

/**
 * La reserva guarda su inicio y su fin, y los turnos libres se calculan del
 * horario semanal: `availability_slots` desaparece. Además agrega cierres,
 * precio de noche, cobros en el sitio, gastos, encargados y fotos.
 */
export class WeeklyScheduleBookings1797984963141 implements MigrationInterface {
  name = 'WeeklyScheduleBookings1797984963141';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "btree_gist"`);
    await queryRunner.query(
      `ALTER TYPE "public"."users_role_enum" ADD VALUE 'business_staff'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_type_enum" ADD VALUE 'rescheduled'`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."expenses_category_enum" AS ENUM('rent', 'utilities', 'maintenance', 'staff', 'other')`,
    );
    await queryRunner.query(
      `CREATE TABLE "expenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "business_id" uuid NOT NULL, "category" "public"."expenses_category_enum" NOT NULL, "amount_cents" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_94c3ceb17e3140abc9282c20610" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "closures" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "business_id" uuid NOT NULL, "service_id" uuid NOT NULL, "start_time" TIMESTAMP WITH TIME ZONE NOT NULL, "end_time" TIMESTAMP WITH TIME ZONE NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_46899be9fc60da350bc4d55a2de" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "service_photos" ("service_id" uuid NOT NULL, "mime_type" character varying(20) NOT NULL, "content" bytea NOT NULL, CONSTRAINT "PK_e1b76396b722f9f758e0973aa05" PRIMARY KEY ("service_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "business_members" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "business_id" uuid NOT NULL, "user_id" uuid, "name" character varying NOT NULL, "invite_hash" character varying(64), "invite_expires_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_0665f675783d42efe8fb5e5697c" PRIMARY KEY ("id"))`,
    );

    await queryRunner.query(
      `ALTER TABLE "services" ADD "kind" character varying(30), ADD "night_price_cents" integer, ADD "photo_updated_at" TIMESTAMP WITH TIME ZONE`,
    );
    await this.upBusinesses(queryRunner);
    await this.upBookings(queryRunner);
    await this.upPayments(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "user_id" DROP NOT NULL`,
    );

    // Los ratos bloqueados que faltan pasan a ser cierres.
    await queryRunner.query(
      `INSERT INTO "closures" ("business_id", "service_id", "start_time", "end_time")
       SELECT "business_id", "service_id", "start_time", "end_time"
       FROM "availability_slots"
       WHERE "status" = 'blocked' AND "deleted_at" IS NULL AND "end_time" > now()`,
    );
    await queryRunner.query(`DROP TABLE "availability_slots"`);
    await queryRunner.query(
      `DROP TYPE "public"."availability_slots_status_enum"`,
    );

    for (const [table, name, column, target] of NEW_FOREIGN_KEYS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" FOREIGN KEY ("${column}") REFERENCES "${target}"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
      );
    }
  }

  /** El horario semanal sale de los horarios creados: lo más temprano y lo más tarde de cada día. */
  private async upBusinesses(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD "city_code" character varying(5), ADD "opening_hours" jsonb, ADD "night_starts_at" integer`,
    );
    await queryRunner.query(
      `WITH local AS (
         SELECT "business_id",
           "start_time" AT TIME ZONE 'America/Bogota' AS starts,
           "end_time" - "start_time" AS lasts
         FROM "availability_slots" WHERE "deleted_at" IS NULL
       ), minutes AS (
         SELECT "business_id", EXTRACT(dow FROM starts)::int AS weekday,
           EXTRACT(epoch FROM starts - date_trunc('day', starts))::int / 60 AS open,
           EXTRACT(epoch FROM starts - date_trunc('day', starts) + lasts)::int / 60 AS close
         FROM local
       ), days AS (
         SELECT "business_id", weekday, min(open) AS open, least(1440, max(close)) AS close
         FROM minutes GROUP BY "business_id", weekday
       ), weeks AS (
         SELECT b."business_id", jsonb_agg(
             CASE WHEN d.open IS NULL THEN 'null'::jsonb
               ELSE jsonb_build_object('open', d.open, 'close', d.close) END
             ORDER BY w.weekday) AS hours
         FROM (SELECT DISTINCT "business_id" FROM days) b
         CROSS JOIN generate_series(0, 6) AS w(weekday)
         LEFT JOIN days d ON d."business_id" = b."business_id" AND d.weekday = w.weekday
         GROUP BY b."business_id"
       )
       UPDATE "businesses" SET "opening_hours" = weeks.hours
       FROM weeks WHERE weeks."business_id" = "businesses"."id"`,
    );
    await queryRunner.query(
      `UPDATE "businesses" SET "opening_hours" = $1 WHERE "opening_hours" IS NULL`,
      [DEFAULT_HOURS],
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" ALTER COLUMN "opening_hours" SET NOT NULL`,
    );
    await normalizeCities(queryRunner);
  }

  private async upBookings(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bookings" ALTER COLUMN "user_id" DROP NOT NULL, ADD "customer_name" character varying, ADD "customer_phone" character varying, ADD "staff_member_id" uuid, ADD "start_time" TIMESTAMP WITH TIME ZONE, ADD "end_time" TIMESTAMP WITH TIME ZONE, ADD "no_show_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `UPDATE "bookings" SET "start_time" = s."start_time", "end_time" = s."end_time", "staff_member_id" = s."staff_member_id"
       FROM "availability_slots" s WHERE s."id" = "bookings"."slot_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ALTER COLUMN "start_time" SET NOT NULL, ALTER COLUMN "end_time" SET NOT NULL, DROP COLUMN "slot_id"`,
    );
    const [{ crossed }] = (await queryRunner.query(
      `SELECT count(*)::int AS crossed FROM "bookings" a JOIN "bookings" b
         ON a."id" < b."id" AND a."service_id" = b."service_id"
         AND a."start_time" < b."end_time" AND a."end_time" > b."start_time"
       WHERE a."status" IN ('pending', 'confirmed') AND b."status" IN ('pending', 'confirmed')`,
    )) as { crossed: number }[];
    if (crossed > 0) {
      throw new Error(
        `Hay ${crossed} pares de reservas activas a la misma hora en la misma cancha. Cancela las que sobran y vuelve a correr la migración.`,
      );
    }
    // Última barrera contra la doble reserva, aunque falle la aplicación.
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD CONSTRAINT "EX_bookings_no_overlap" EXCLUDE USING gist (
         (COALESCE("staff_member_id", "service_id")) WITH =,
         tstzrange("start_time", "end_time") WITH &&
       ) WHERE ("status" IN ('pending', 'confirmed'))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bookings_business_start" ON "bookings" ("business_id", "start_time")`,
    );
  }

  private async upPayments(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ADD "paid_at" TIMESTAMP WITH TIME ZONE, ADD "refunded_at" TIMESTAMP WITH TIME ZONE, ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    // Se compara como texto: 'refund_pending' pudo crearse en esta misma transacción.
    await queryRunner.query(
      `UPDATE "payments" p SET "paid_at" = p."created_at",
         "refunded_at" = CASE WHEN p."status" = 'refunded' THEN COALESCE(b."cancelled_at", p."created_at") END
       FROM "bookings" b
       WHERE b."id" = p."booking_id" AND p."status"::text IN ('approved', 'refund_pending', 'refunded')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, name] of NEW_FOREIGN_KEYS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP CONSTRAINT "${name}"`,
      );
    }
    await queryRunner.query(
      `CREATE TYPE "public"."availability_slots_status_enum" AS ENUM('available', 'booked', 'blocked')`,
    );
    await queryRunner.query(
      `CREATE TABLE "availability_slots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "business_id" uuid NOT NULL, "service_id" uuid NOT NULL, "staff_member_id" uuid, "start_time" TIMESTAMP WITH TIME ZONE NOT NULL, "end_time" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."availability_slots_status_enum" NOT NULL DEFAULT 'available', "capacity" integer NOT NULL DEFAULT '1', "booked_count" integer NOT NULL DEFAULT '0', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_availability_slots" PRIMARY KEY ("id"))`,
    );
    for (const [name, column, target] of [
      ['FK_6d943ec21f19c316ee80b78fc78', 'business_id', 'businesses'],
      ['FK_2a7b3ff0bd663b633420630cd4e', 'service_id', 'services'],
      ['FK_74b3663d9a63e479ce684a7e3f6', 'staff_member_id', 'staff_members'],
    ]) {
      await queryRunner.query(
        `ALTER TABLE "availability_slots" ADD CONSTRAINT "${name}" FOREIGN KEY ("${column}") REFERENCES "${target}"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
      );
    }

    // Cada reserva recupera un horario propio, con su mismo id.
    await queryRunner.query(
      `INSERT INTO "availability_slots" ("id", "business_id", "service_id", "staff_member_id", "start_time", "end_time", "status", "booked_count")
       SELECT "id", "business_id", "service_id", "staff_member_id", "start_time", "end_time",
         (CASE WHEN "status" = 'cancelled' THEN 'available' ELSE 'booked' END)::"public"."availability_slots_status_enum",
         CASE WHEN "status" = 'cancelled' THEN 0 ELSE 1 END
       FROM "bookings"`,
    );
    await queryRunner.query(
      `INSERT INTO "availability_slots" ("business_id", "service_id", "start_time", "end_time", "status")
       SELECT "business_id", "service_id", "start_time", "end_time", 'blocked'
       FROM "closures" WHERE "deleted_at" IS NULL`,
    );

    await queryRunner.query(`DROP INDEX "IDX_bookings_business_start"`);
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP CONSTRAINT "EX_bookings_no_overlap", ADD "slot_id" uuid`,
    );
    // Antes toda reserva era de una cuenta: las apartadas quedan a nombre del dueño.
    await queryRunner.query(
      `UPDATE "bookings" SET "slot_id" = "bookings"."id",
         "user_id" = COALESCE("bookings"."user_id", b."owner_id"),
         "notes" = concat_ws(' ', "bookings"."notes", "bookings"."customer_name", "bookings"."customer_phone")
       FROM "businesses" b WHERE b."id" = "bookings"."business_id"`,
    );
    await queryRunner.query(
      `UPDATE "notifications" SET "user_id" = b."user_id" FROM "bookings" b
       WHERE b."id" = "notifications"."booking_id" AND "notifications"."user_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ALTER COLUMN "slot_id" SET NOT NULL, ALTER COLUMN "user_id" SET NOT NULL, DROP COLUMN "customer_name", DROP COLUMN "customer_phone", DROP COLUMN "staff_member_id", DROP COLUMN "start_time", DROP COLUMN "end_time", DROP COLUMN "no_show_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD CONSTRAINT "FK_409d5b76fb2b0501a8c72dd4eeb" FOREIGN KEY ("slot_id") REFERENCES "availability_slots"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ALTER COLUMN "user_id" SET NOT NULL`,
    );

    await queryRunner.query(
      `UPDATE "payments" SET "status" = 'rejected' WHERE "deleted_at" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP COLUMN "paid_at", DROP COLUMN "refunded_at", DROP COLUMN "deleted_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "city_code", DROP COLUMN "opening_hours", DROP COLUMN "night_starts_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN "kind", DROP COLUMN "night_price_cents", DROP COLUMN "photo_updated_at"`,
    );
    for (const table of [
      'business_members',
      'service_photos',
      'closures',
      'expenses',
    ]) {
      await queryRunner.query(`DROP TABLE "${table}"`);
    }
    await queryRunner.query(`DROP TYPE "public"."expenses_category_enum"`);

    await removeEnumValue(
      queryRunner,
      { table: 'users', column: 'role' },
      'business_staff',
      'customer',
      ['customer', 'business_owner', 'admin'],
    );
    await removeEnumValue(
      queryRunner,
      { table: 'notifications', column: 'type' },
      'rescheduled',
      'confirmation',
      ['confirmation', 'reminder_24h', 'reminder_1h', 'cancellation'],
    );
    await queryRunner.query(`DROP EXTENSION "btree_gist"`);
  }
}
