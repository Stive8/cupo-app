import { NextResponse } from 'next/server';
import { LAST_BOOKING_COOKIE } from '@/lib/server/last-booking';
import { SESSION_COOKIE } from '@/lib/server/session';

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SESSION_COOKIE);
  response.cookies.delete(LAST_BOOKING_COOKIE);
  return response;
}
