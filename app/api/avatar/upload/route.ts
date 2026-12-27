import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';

export async function POST(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const filename = searchParams.get('filename');

  if (!filename) {
    return NextResponse.json({ error: 'filename is required' }, { status: 400 });
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  const body = request.body;
  if (!body) {
    return NextResponse.json({ error: 'empty body' }, { status: 400 });
  }

  const blob = await put(`avatars/${safeName}`, body, {
    access: 'public',
    addRandomSuffix: true,
  });

  return NextResponse.json(blob);
}