import { NextResponse, type NextRequest } from 'next/server';
import { KINDS, titleOf } from '@/lib/accounts';
import { dayKey, formatTime, isMonth } from '@/lib/format';
import { apiFetch, ApiError } from '@/lib/server/api';
import { requirePanel } from '@/lib/server/session';
import type { MonthReport } from '@/lib/types/api';

/** Excel corre como fórmula lo que empieza así, y el nombre lo escribe el cliente. */
const cell = (value: string) =>
  `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replaceAll('"', '""')}"`;

/** Los movimientos del mes en un archivo que Excel abre con sus columnas. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ businessId: string }> },
) {
  const { businessId } = await params;
  const month = request.nextUrl.searchParams.get('mes') ?? undefined;
  if (!isMonth(month)) return new NextResponse('Elige un mes válido', { status: 400 });
  const { token } = await requirePanel();

  try {
    const { movements } = await apiFetch<MonthReport>(`/accounts/${businessId}/report`, {
      token,
      query: { month },
    });
    const rows = [...movements].reverse().map((movement) => {
      const pesos = Math.abs(movement.amountCents) / 100;
      const isIn = movement.amountCents > 0;
      return [
        dayKey(movement.at),
        cell(formatTime(movement.at).replaceAll('\u00a0', ' ')),
        cell(KINDS[movement.kind]),
        cell(titleOf(movement)),
        isIn ? pesos : '',
        isIn ? '' : pesos,
      ].join(';');
    });
    // La marca del principio hace que Excel lea bien las tildes.
    const file = `\ufeff${['Fecha;Hora;Tipo;Detalle;Entró;Salió', ...rows].join('\r\n')}\r\n`;
    return new NextResponse(file, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="cuentas-${month}.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return new NextResponse(error.message, { status: error.status });
  }
}
