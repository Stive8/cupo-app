/**
 * Datos de conexión, los mismos para la app y para las migraciones. Los
 * servicios en la nube (Neon) dan una sola dirección, `DATABASE_URL`; en local
 * se usan las variables `DB_*`.
 */
export function databaseConnection(env: NodeJS.ProcessEnv) {
  const url = env.DATABASE_URL?.trim();
  if (url) {
    // TypeORM no lee el `sslmode` de la dirección. Se cifra y se verifica el
    // certificado, salvo que la dirección diga lo contrario.
    const sslMode = new URL(url).searchParams.get('sslmode');
    return { url, ssl: sslMode !== 'disable' };
  }
  return {
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  };
}
