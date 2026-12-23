import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '../../users/entities/user.entity';
import { Roles } from './roles.decorator';

/** Rutas del panel que usan el dueño y sus encargados. */
export const Panel = () =>
  applyDecorators(
    ApiBearerAuth(),
    Roles(UserRole.BUSINESS_OWNER, UserRole.BUSINESS_STAFF),
  );

/** Rutas del panel solo para el dueño: cuentas, equipo y publicación. */
export const OwnerOnly = () =>
  applyDecorators(ApiBearerAuth(), Roles(UserRole.BUSINESS_OWNER));
