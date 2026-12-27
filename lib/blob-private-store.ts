import { put } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { signAvatarViewToken } from '@/lib/avatar-blob';

const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

export type BlobUploadFolder = 'avatars' | 'uploads';

export async function storePrivateImageUpload(
  request: Request,
  folder: BlobUploadFolder,
): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const filename = searchParams.get('filename');

  if (!filename) {
    return NextResponse.json({ error: 'filename is required' }, { status: 400 });
  }

  const contentLength = request.headers.get('content-length');
  if (contentLength && Number(contentLength) > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: 'File too large' }, { status: 413 });
  }

  const contentType = request.headers.get('content-type') || '';
  if (contentType && !contentType.startsWith('image/')) {
    return NextResponse.json({ error: 'Images only' }, { status: 415 });
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

  const body = request.body;
  if (!body) {
    return NextResponse.json({ error: 'empty body' }, { status: 400 });
  }

  const blob = await put(`${folder}/${safeName}`, body, {
    access: 'private',
    addRandomSuffix: true,
    contentType: contentType || undefined,
  });

  const viewToken = signAvatarViewToken(blob.pathname);
  if (!viewToken) {
    return NextResponse.json(
      { error: 'Blob view signing is not configured' },
      { status: 503 },
    );
  }

  return NextResponse.json({ ...blob, viewToken });
}