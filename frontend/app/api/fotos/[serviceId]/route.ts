import { NextResponse } from 'next/server';
import { BACKEND_URL, fetchBackend } from '@/lib/server/backend';
import { getSession } from '@/lib/server/session';

type Context = { params: Promise<{ serviceId: string }> };

const photoEndpoint = (serviceId: string) =>
  `${BACKEND_URL}/services/${encodeURIComponent(serviceId)}/photo`;

export async function GET(_request: Request, { params }: Context) {
  const { serviceId } = await params;
  const res = await fetchBackend(photoEndpoint(serviceId), { cache: 'no-store' }).catch(() => null);
  if (!res?.ok) return new NextResponse(null, { status: res?.status ?? 503 });
  return new NextResponse(res.body, {
    headers: {
      'Content-Type': res.headers.get('Content-Type') ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      // La dirección cambia cada vez que se sube otra foto.
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

export async function POST(request: Request, { params }: Context) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ message: 'Tu sesión terminó' }, { status: 401 });
  }
  const { serviceId } = await params;
  const photo = (await request.formData()).get('photo');
  if (!(photo instanceof File)) {
    return NextResponse.json({ message: 'Elige una foto' }, { status: 400 });
  }

  const body = new FormData();
  body.set('photo', photo);
  const res = await fetchBackend(photoEndpoint(serviceId), {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.token}` },
    body,
  }).catch(() => null);
  if (res?.ok) return NextResponse.json({ success: true });
  const json = await res?.json().catch(() => null);
  return NextResponse.json(
    { message: json?.message ?? 'No pudimos guardar la foto' },
    { status: res?.status ?? 503 },
  );
}
