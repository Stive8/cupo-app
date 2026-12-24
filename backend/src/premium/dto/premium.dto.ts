import { IsIn, IsInt, Max, Min } from 'class-validator';
import {
  BusinessStatus,
  BusinessVertical,
} from '../../businesses/entities/business.entity';
import { PremiumKind } from '../entities/premium-grant.entity';

/** La prueba no se da a mano: la activa el dueño. */
const GRANTED = [PremiumKind.PAID, PremiumKind.FOUNDER, PremiumKind.COURTESY];

export class GrantPremiumDto {
  @IsIn(GRANTED, { message: 'Elige por qué lo activas' })
  kind: PremiumKind;

  @IsInt()
  @Min(1, { message: 'Mínimo un mes' })
  @Max(12, { message: 'Máximo 12 meses' })
  months: number;
}

/** El plan de un negocio, como lo ve su dueño. */
export interface PremiumStatus {
  /** Null si está en el plan gratis. */
  until: Date | null;
  kind: PremiumKind | null;
  canTry: boolean;
  trialDays: number;
  priceCents: number;
}

/** Un negocio en la lista de quien administra Reservanza. */
export interface AdminBusiness {
  id: string;
  name: string;
  vertical: BusinessVertical;
  address: string;
  city: string;
  status: BusinessStatus;
  /** Cuándo se comprobó que existe; null si falta. */
  reviewedAt: Date | null;
  reviewNote: string | null;
  createdAt: Date;
  ownerName: string;
  ownerEmail: string | null;
  phone: string | null;
  until: Date | null;
  kind: PremiumKind | null;
  usedTrial: boolean;
}
