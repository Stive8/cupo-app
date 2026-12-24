import { bookedName } from '@/lib/booking-text';
import { getBookingByLink } from '@/lib/server/bookings';

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Archivo de calendario, que abren iPhone, Android y computador. */
export async function GET(_: Request, { params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Reservanza//Reservas//ES',
    'BEGIN:VEVENT',
    `UID:${booking.id}@reservanza`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(booking.startTime)}`,
    `DTEND:${stamp(booking.endTime)}`,
    `SUMMARY:${escape(`${bookedName(booking)}, ${booking.businessName}`)}`,
    `LOCATION:${escape(`${booking.businessAddress}, ${booking.businessCity}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Response(`${lines.join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="reserva.ics"',
    },
  });
}
