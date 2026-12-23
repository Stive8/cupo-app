import { databaseConnection } from './connection';

describe('databaseConnection', () => {
  it('usa las variables DB_* si no hay DATABASE_URL', () => {
    expect(
      databaseConnection({
        DATABASE_URL: '',
        DB_HOST: 'localhost',
        DB_PORT: '5432',
        DB_USER: 'cupo',
        DB_PASSWORD: 'clave',
        DB_NAME: 'cupo_db',
      }),
    ).toEqual({
      host: 'localhost',
      port: 5432,
      username: 'cupo',
      password: 'clave',
      database: 'cupo_db',
    });
  });

  it('con DATABASE_URL cifra la conexión', () => {
    const url = 'postgresql://u:p@db.example.com/cupo?sslmode=require';
    expect(databaseConnection({ DATABASE_URL: ` ${url}\n` })).toEqual({
      url,
      ssl: true,
    });
    expect(
      databaseConnection({ DATABASE_URL: 'postgresql://u:p@db.example.com/c' }),
    ).toMatchObject({ ssl: true });
  });

  it('solo deja de cifrar si la dirección lo pide', () => {
    expect(
      databaseConnection({
        DATABASE_URL: 'postgresql://u:p@localhost/c?sslmode=disable',
      }),
    ).toMatchObject({ ssl: false });
  });
});
