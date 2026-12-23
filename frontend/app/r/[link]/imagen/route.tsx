import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { notFound } from 'next/navigation';
import { ImageResponse } from 'next/og';
import { fullDay, placeOf, whatOf } from '@/lib/booking-text';
import { formatShortRange } from '@/lib/format';
import { BLOCK, RING, WORD } from '@/lib/logo';
import { getBookingByLink } from '@/lib/server/bookings';

const WIDTH = 1080;
const HEIGHT = 1350;
const BLUE = '#1B35C7';
const RING_BLUE = '#3A54DE';
const AMBER = '#FFB733';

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

  const [heading, body] = await Promise.all([
    font('Lexend-SemiBold.ttf'),
    font('SourceSans3-Regular.ttf'),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: BLUE,
        color: '#fff',
        fontFamily: 'Body',
        fontSize: 42,
      }}
    >
      {/* El símbolo de Cupo, cortado por el borde. */}
      <svg
        width={860}
        height={860}
        viewBox="0 0 56 56"
        style={{ position: 'absolute', top: -330, right: -190 }}
      >
        <path d={RING} fill="none" stroke={RING_BLUE} strokeWidth="13" />
      </svg>
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '96px 80px 80px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', color: AMBER }}>
            <svg width={52} height={52} viewBox="0 0 24 24">
              <path d="M4 12.5L9.5 18L20 6.5" fill="none" stroke={AMBER} strokeWidth="3.4" />
            </svg>
            <span style={{ marginLeft: 20 }}>Reserva confirmada</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', margin: '300px 0 48px' }}>
            <span style={{ fontSize: 52, color: '#DCE3FF' }}>{fullDay(booking)}</span>
            <span
              style={{
                fontFamily: 'Heading',
                fontSize: 116,
                lineHeight: 1.08,
                letterSpacing: '-0.045em',
              }}
            >
              {formatShortRange(booking)}
            </span>
          </div>
          <div style={{ display: 'block', lineClamp: 1 }}>{plain(whatOf(booking))}</div>
          <div style={{ display: 'block', lineClamp: 1, marginTop: 10 }}>
            {plain(booking.businessName)}
          </div>
          <div style={{ display: 'block', lineClamp: 2, marginTop: 10 }}>
            {plain(placeOf(booking))}
          </div>
        </div>
        <svg width={264} height={78} viewBox="0 0 237 70">
          <path d={RING} fill="none" stroke="#fff" strokeWidth="13" />
          <rect {...BLOCK} fill={AMBER} />
          <path d={WORD} transform="translate(69 -0.3) scale(0.884)" fill="#fff" />
        </svg>
      </div>
    </div>,
    {
      width: WIDTH,
      height: HEIGHT,
      fonts: [
        { name: 'Heading', data: heading, weight: 600 },
        { name: 'Body', data: body, weight: 400 },
      ],
      headers: { 'Cache-Control': 'private, no-store' },
    },
  );
}
