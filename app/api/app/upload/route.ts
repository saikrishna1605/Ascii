import { storePrivateImageUpload } from '@/lib/blob-private-store';

export async function POST(request: Request) {
  return storePrivateImageUpload(request, 'uploads');
}