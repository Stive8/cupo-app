import { applyDecorators } from '@nestjs/common';
import { Matches } from 'class-validator';
import { NormalizePhone } from '../transforms';

/** Celular colombiano; se guarda como "+573001234567". */
export const IsMobile = () =>
  applyDecorators(
    NormalizePhone(),
    Matches(/^\+573\d{9}$/, {
      message: 'El celular debe tener 10 dígitos y empezar por 3',
    }),
  );
