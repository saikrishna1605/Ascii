import { head } from '@vercel/blob';
import { NextResponse } from 'next/server';

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const pathname = searchParams.get('pathname');

  if (!pathname) {
    return NextResponse.json({ error: 'pathname is required' }, { status: 400 });
  }

  const details = await head(pathname);

  return NextResponse.redirect(details.url, 302);
}