import { applyDecorators } from '@nestjs/common';
import { IsEmail, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../transforms';

/** Correo de quien reserva; se guarda en minúsculas. */
export const IsBookingEmail = () =>
  applyDecorators(
    NormalizeEmail(),
    IsEmail({}, { message: 'Escribe un correo válido' }),
    MaxLength(254, { message: 'Escribe un correo válido' }),
  );
