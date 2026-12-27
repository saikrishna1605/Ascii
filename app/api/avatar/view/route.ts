import { get } from '@vercel/blob';
import { type NextRequest, NextResponse } from 'next/server';
import {
  canReadAvatarBlob,
  getAuthenticatedUserId,
  isValidBlobPathname,
} from '@/lib/avatar-blob';

export async function GET(request: NextRequest) {
  const pathname = request.nextUrl.searchParams.get('pathname');
  if (!isValidBlobPathname(pathname)) {
    return NextResponse.json({ error: 'Invalid pathname' }, { status: 400 });
  }

  const viewToken = request.nextUrl.searchParams.get('token');

  const userId = await getAuthenticatedUserId();
  if (!(await canReadAvatarBlob(userId, pathname, viewToken))) {
    return NextResponse.json(
      { error: userId ? 'Forbidden' : 'Unauthorized' },
      { status: userId ? 403 : 401 },
    );
  }

  const result = await get(pathname, {
    access: 'private',
  });
  if (result?.statusCode !== 200) {
    return new NextResponse('Not found', { status: 404 });
  }

  const inlineTypes =
    /^((image|audio|video)\/[a-z0-9.-]+|text\/plain|application\/(json|pdf))$/i;
  let contentDisposition = result.blob.contentDisposition || 'attachment';
  if (!inlineTypes.test(result.blob.contentType)) {
    contentDisposition = contentDisposition.replace(/^inline/i, 'attachment');
  }

  return new NextResponse(result.stream, {
    headers: {
      'Cache-Control': 'private, no-cache',
      'Content-Type': result.blob.contentType,
      'Content-Disposition': contentDisposition,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}