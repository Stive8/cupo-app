'use server';

import { revalidatePath } from 'next/cache';
import { panelRequest, type ActionResult } from '@/lib/server/action';
import type {
  BookingView,
  Business,
  BusinessWithServices,
  DayHours,
  ExpenseCategory,
  MoveOption,
  Payment,
  Service,
} from '@/lib/types/api';

type Method = Parameters<typeof panelRequest>[0];

async function change<T = unknown>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<ActionResult<T>> {
  const result = await panelRequest<T>(method, path, body);
  // También si falla: casi siempre es porque alguien más cambió la agenda.
  revalidatePath('/panel/[businessId]', 'layout');
  return result;
}

export interface CourtInput {
  name: string;
  kind: string | null;
  durationMinutes: number;
  priceCents: number;
  nightPriceCents: number | null;
}

export interface BusinessInput {
  name: string;
  address: string;
  phone: string;
  cityCode: string;
  openingHours: DayHours[];
  nightStartsAt: number | null;
  depositPercentage: number;
}

export interface TurnRange {
  serviceId?: string;
  startTime: string;
  endTime: string;
}

/* Negocio y canchas */

// Sin refrescar: el registro sigue abierto mientras sube las fotos.
export const createBusiness = async (body: BusinessInput & { services: CourtInput[] }) =>
  panelRequest<BusinessWithServices>('POST', '/businesses', body);

export const updateBusiness = async (id: string, body: Partial<BusinessInput>) =>
  change<Business>('PATCH', `/businesses/${id}`, body);

export const publishBusiness = async (id: string) => change('POST', `/businesses/${id}/publish`);

export const createCourt = async (businessId: string, body: CourtInput) =>
  change<Service>('POST', '/services', { ...body, businessId });

export const updateCourt = async (id: string, body: Partial<CourtInput>) =>
  change<Service>('PATCH', `/services/${id}`, body);

export const removeCourt = async (id: string) => change('DELETE', `/services/${id}`);

/* Agenda */

export const bookTurn = async (
  businessId: string,
  body: {
    serviceId: string;
    startTime: string;
    turns: number;
    customerName: string;
    customerPhone?: string;
  },
) => change<BookingView>('POST', `/bookings/business/${businessId}`, body);

export const closeTurns = async (businessId: string, range: TurnRange) =>
  change('POST', `/agenda/${businessId}/close`, range);

export async function openTurns(businessId: string, ranges: TurnRange[]): Promise<ActionResult> {
  let result: ActionResult = { ok: true, data: null };
  for (const range of ranges) {
    result = await change('POST', `/agenda/${businessId}/open`, range);
    if (!result.ok) break;
  }
  return result;
}

export const listMoveOptions = async (id: string, day: string) =>
  panelRequest<MoveOption[]>('GET', `/bookings/${id}/move-options?day=${day}`);

export const moveBooking = async (id: string, body: { serviceId: string; startTime: string }) =>
  change('POST', `/bookings/${id}/reschedule`, body);

export const setNoShow = async (id: string, noShow: boolean) =>
  change('POST', `/bookings/${id}/no-show`, { noShow });

export const cancelBooking = async (id: string) =>
  change('POST', `/bookings/${id}/cancel-by-business`);

/* Dinero */

export const collectPayment = async (bookingId: string, provider: 'cash' | 'transfer') =>
  change<Payment>('POST', `/payments/booking/${bookingId}/collect`, { provider });

export const undoCollect = async (paymentId: string) => change('DELETE', `/payments/${paymentId}`);

export const setRefunded = async (bookingId: string, refunded: boolean) =>
  change(refunded ? 'POST' : 'DELETE', `/payments/booking/${bookingId}/refunded`);

export const createExpense = async (
  businessId: string,
  body: { amountCents: number; category: ExpenseCategory },
) => change<{ id: string }>('POST', `/accounts/${businessId}/expenses`, body);

export const removeExpense = async (id: string) => change('DELETE', `/accounts/expenses/${id}`);

/* Personas con acceso */

export const inviteMember = async (businessId: string, name: string) =>
  change<{ id: string; name: string; token: string }>('POST', `/team/business/${businessId}`, {
    name,
  });

export const removeMember = async (id: string) => change('DELETE', `/team/${id}`);
