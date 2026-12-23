import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import { ImageResponse } from 'next/og';
import { BarberPole, POLE_BACKGROUND } from '@/components/barber-pole';
import { fullDay, placeOf, whatOf } from '@/lib/booking-text';
import { courtKind } from '@/lib/courts';
import { formatTimeRange } from '@/lib/format';
import { getBookingByLink } from '@/lib/server/bookings';

const WIDTH = 1080;
const HEIGHT = 1350;
const COURT_HEIGHT = 560;

const font = (file: string) => readFile(join(process.cwd(), 'assets/fonts', file));

/**
 * Deja solo lo que traen las dos fuentes. Por un emoji, el generador sale a
 * buscar el dibujo a otro sitio, y si no responde la imagen no se crea.
 */
const plain = (text: string) =>
  text
    .replace(/[^\u0020-\u017F\u2013\u2014\u2018-\u201D\u2022]/g, '')
    .replace(/ +/g, ' ')
    .trim();

/** Imagen para compartir la reserva. Sin nombre, celular ni enlace de quien reservó. */
export async function GET(_: Request, { params }: { params: Promise<{ link: string }> }) {
  const booking = await getBookingByLink((await params).link);
  if (booking.status !== 'confirmed') notFound();

  const isBarbershop = booking.businessVertical === 'barbershop';
  const { color, lines } = courtKind(booking.serviceKind);
  const [heading, body] = await Promise.all([
    font('BricolageGrotesque-SemiBold.ttf'),
    font('PlusJakartaSans-Medium.ttf'),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#fff',
        color: '#17211B',
        fontFamily: 'Body',
        fontSize: 42,
      }}
    >
      <div
        style={{
          height: COURT_HEIGHT,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: isBarbershop ? POLE_BACKGROUND : color,
        }}
      >
        <svg width={840} height={560} viewBox="0 0 120 80">
          {isBarbershop ? (
            BarberPole()
          ) : (
            <path d={lines} fill="none" stroke="#fff" strokeWidth="1.2" />
          )}
        </svg>
      </div>
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 72px 60px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', color: '#1D6240' }}>
            <svg width={56} height={56} viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="12" fill="#1D6240" />
              <path d="M7 12.5L10.5 16L17 9" fill="none" stroke="#fff" strokeWidth="2.4" />
            </svg>
            <span style={{ marginLeft: 20 }}>Reserva confirmada</span>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              margin: '28px 0 32px',
              fontFamily: 'Heading',
              fontSize: 80,
              lineHeight: 1.12,
              letterSpacing: '-0.02em',
            }}
          >
            <span>{fullDay(booking)}</span>
            <span>{formatTimeRange(booking)}</span>
          </div>
          <div style={{ display: 'block', lineClamp: 1 }}>{plain(whatOf(booking))}</div>
          <div style={{ display: 'block', lineClamp: 1, marginTop: 10 }}>{plain(booking.businessName)}</div>
          <div style={{ display: 'block', lineClamp: 2, marginTop: 10, color: '#536158' }}>
            {plain(placeOf(booking))}
          </div>
        </div>
        <div style={{ display: 'flex', fontFamily: 'Heading', color: '#1D6240' }}>Cupo</div>
      </div>
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: 'Heading', data: heading, weight: 600 },
        { name: 'Body', data: body, weight: 500 },
      ],
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
