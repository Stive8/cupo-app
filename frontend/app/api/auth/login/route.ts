import { openSession } from '@/lib/server/session';

export async function POST(request: Request) {
  return openSession('/auth/login', await request.json());
}
