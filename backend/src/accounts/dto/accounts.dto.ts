import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { ExpenseCategory } from '../entities/expense.entity';

export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

export class AccountsQueryDto {
  @IsIn(PERIODS)
  period: Period;
}

export class CreateExpenseDto {
  @IsInt()
  @Min(100, { message: 'Escribe cuánto pagaste' })
  @Max(2_000_000_000, { message: 'El máximo por gasto es $20.000.000' })
  amountCents: number;

  @IsEnum(ExpenseCategory, { message: 'Elige en qué lo gastaste' })
  category: ExpenseCategory;
}

export class ReportQueryDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/, { message: 'Elige un mes válido' })
  month: string;
}

export class StaffShareDto {
  /** Null quita el porcentaje. */
  @IsOptional()
  @IsInt({ message: 'Escribe un número entero' })
  @Min(0, { message: 'Escribe un porcentaje de 0 a 100' })
  @Max(100, { message: 'Escribe un porcentaje de 0 a 100' })
  percentage: number | null;
}

/** Un movimiento de dinero: lo que entra es positivo y lo que sale, negativo. */
export interface Movement {
  id: string;
  at: Date;
  kind: 'cash' | 'transfer' | 'wompi' | 'direct' | 'refund' | 'expense';
  amountCents: number;
  /** Quién pagó o a quién se le devolvió; null en los gastos. */
  customerName: string | null;
  category: ExpenseCategory | null;
}

export interface DayTotal {
  day: string;
  inCents: number;
  outCents: number;
}

export interface AccountsSummary {
  from: string;
  to: string;
  inCents: number;
  outCents: number;
  byProvider: { cash: number; transfer: number; wompi: number; direct: number };
  /** Solo en el periodo de un día, del más reciente al más viejo. */
  movements: Movement[];
  /** Solo en semana y mes, del más reciente al más viejo. */
  days: DayTotal[];
}

export interface Totals {
  inCents: number;
  outCents: number;
}

/** Lo atendido en el mes por un barbero o en una cancha. */
export interface PlaceReport {
  id: string;
  name: string;
  /** Reservas a las que el cliente llegó. */
  bookings: number;
  /** Lo que valen, aunque falte cobrar alguna. */
  soldCents: number;
  /** Lo que le toca al barbero; null en canchas o si no se ha puesto. */
  sharePercentage: number | null;
  shareCents: number | null;
}

export interface MonthReport extends Totals {
  month: string;
  /** El mes anterior; si este va por la mitad, hasta la misma altura. */
  previous: Totals & { month: string; isPartial: boolean };
  /** Si `places` son personas; si no, son canchas. */
  isByStaff: boolean;
  places: PlaceReport[];
  movements: Movement[];
}
