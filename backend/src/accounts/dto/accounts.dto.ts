import { IsEnum, IsIn, IsInt, Max, Min } from 'class-validator';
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
