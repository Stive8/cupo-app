import { openSession } from '@/lib/server/session';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  return openSession(
    `/team/invitations/${encodeURIComponent(token)}/accept`,
    await request.json(),
  );
}
