import { applyDecorators } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Contraseña que alguien está creando. bcrypt solo usa los primeros 72 bytes. */
export const IsNewPassword = () =>
  applyDecorators(
    IsString(),
    MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres' }),
    MaxLength(72, {
      message: 'La contraseña puede tener máximo 72 caracteres',
    }),
  );
