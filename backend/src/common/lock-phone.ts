import { EntityManager } from 'typeorm';

/** Pone en fila lo que pasa al mismo tiempo con un celular, hasta que cierre la transacción. */
export async function lockPhone(
  manager: EntityManager,
  phone: string,
): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    phone,
  ]);
}
