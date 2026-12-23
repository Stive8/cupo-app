import { EntityManager } from 'typeorm';

/** Pone en fila lo que pasa al mismo tiempo con un celular o un correo, hasta que cierre la transacción. */
export async function lockContact(
  manager: EntityManager,
  contact: string,
): Promise<void> {
  await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
    contact,
  ]);
}
