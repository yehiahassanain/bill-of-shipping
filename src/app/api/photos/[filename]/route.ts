import { NextResponse } from 'next/server';
import path from 'path';
import { findPhotoByFilename } from '@/lib/db';
import { readStoredFile } from '@/lib/storage';

const MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

export async function GET(_req: Request, ctx: RouteContext<'/api/photos/[filename]'>) {
  const { filename } = await ctx.params;
  const safeName = path.basename(filename);

  const photo = await findPhotoByFilename(safeName);
  const stored = await readStoredFile('photos', safeName, photo?.blobUrl);
  if (!stored) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const ext = safeName.split('.').pop()?.toLowerCase() || 'jpg';
  const contentType = stored.contentType || photo?.mimeType || MIME_MAP[ext] || 'image/jpeg';

  return new NextResponse(stored.data as BodyInit, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
