import { config } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';

// quiet: true evita que dotenv imprima su mensaje "injected env" con tips
// promocionales (algunos referencian productos externos de terceros) en la
// salida de los comandos de migración.
config({ quiet: true });

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  synchronize: false,
  entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
});
