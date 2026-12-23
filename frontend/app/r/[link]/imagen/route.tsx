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
const COURT_HEIGHT = 460;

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
    font('LondrinaSolid-Regular.ttf'),
    font('Asap-Medium.ttf'),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#4A1240',
        color: '#fff',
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
        <svg width={690} height={460} viewBox="0 0 120 80">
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
          <div style={{ display: 'flex', alignItems: 'center', color: '#fff' }}>
            <svg width={56} height={56} viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="12" fill="#FFC629" />
              <path d="M7 12.5L10.5 16L17 9" fill="none" stroke="#4A1240" strokeWidth="3" />
            </svg>
            <span style={{ marginLeft: 20 }}>Reserva confirmada</span>
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              margin: '28px 0 32px',
              fontFamily: 'Heading',
              fontSize: 108,
              lineHeight: 1,
              color: '#FFC629',
            }}
          >
            <span>{fullDay(booking)}</span>
            <span>{formatTimeRange(booking)}</span>
          </div>
          <div style={{ display: 'block', lineClamp: 1 }}>{plain(whatOf(booking))}</div>
          <div style={{ display: 'block', lineClamp: 1, marginTop: 10 }}>
            {plain(booking.businessName)}
          </div>
          <div style={{ display: 'block', lineClamp: 2, marginTop: 10 }}>
            {plain(placeOf(booking))}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            fontFamily: 'Heading',
            fontSize: 60,
            color: '#FFC629',
          }}
        >
          <svg width={52} height={52} viewBox="0 0 24 24" style={{ marginRight: 16 }}>
            <path
              d="M12 1a11 11 0 1 0 9.5 16.5l-5.2-3A5 5 0 1 1 16.3 9.5l5.2-3A11 11 0 0 0 12 1Z"
              fill="#FFC629"
            />
            <circle cx="19.5" cy="12" r="3.2" fill="#fff" />
          </svg>
          Cupo
        </div>
      </div>
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: 'Heading', data: heading, weight: 400 },
        { name: 'Body', data: body, weight: 500 },
      ],
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
