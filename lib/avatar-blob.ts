import { createHmac, timingSafeEqual } from 'crypto';

export function isValidBlobPathname(pathname: string | null): pathname is string {
  if (!pathname || /%|^https?:/.test(pathname)) {
    return false;
  }
  try {
    const decodedPath = decodeURIComponent(
      new URL(`https://blob.invalid/${pathname}`).pathname,
    );
    return decodedPath === `/${pathname}`;
  } catch {
    return false;
  }
}

function viewSecret(): string | undefined {
  return process.env.BLOB_VIEW_SECRET || process.env.BLOB_READ_WRITE_TOKEN;
}

export function signAvatarViewToken(pathname: string): string | null {
  const secret = viewSecret();
  if (!secret) return null;
  return createHmac('sha256', secret).update(pathname).digest('base64url');
}

export function verifyAvatarViewToken(pathname: string, token: string): boolean {
  const expected = signAvatarViewToken(pathname);
  if (!expected) return false;
  try {
    const a = Buffer.from(token);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function getAuthenticatedUserId(): Promise<string | null> {
  return null;
}

const PRIVATE_BLOB_PREFIXES = ['avatars/', 'uploads/'];

export function isAllowedPrivateBlobPath(pathname: string): boolean {
  return PRIVATE_BLOB_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export async function canReadAvatarBlob(
  userId: string | null,
  pathname: string,
  viewToken: string | null,
): Promise<boolean> {
  if (!isAllowedPrivateBlobPath(pathname)) return false;
  if (userId) {
    return false;
  }
  if (viewToken && verifyAvatarViewToken(pathname, viewToken)) {
    return true;
  }
  return false;
}