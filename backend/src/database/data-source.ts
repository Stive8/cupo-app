import { config } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { databaseConnection } from './connection';

// quiet: true evita que dotenv imprima su mensaje "injected env" con tips
// promocionales (algunos referencian productos externos de terceros) en la
// salida de los comandos de migración.
config({ quiet: true });

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...databaseConnection(process.env),
  synchronize: false,
  entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
});
