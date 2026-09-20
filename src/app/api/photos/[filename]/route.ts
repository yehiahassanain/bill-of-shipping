import { NextResponse } from 'next/server';
import { PHOTOS_DIR } from '@/lib/db';
import { readFile } from 'fs/promises';
import path from 'path';

export async function GET(_req: Request, ctx: RouteContext<'/api/photos/[filename]'>) {
  const { filename } = await ctx.params;
  const safeName = path.basename(filename);
  try {
    const buffer = await readFile(path.join(PHOTOS_DIR, safeName));
    const ext = safeName.split('.').pop()?.toLowerCase() || 'jpg';
    const mimeMap: Record<string, string> = {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      gif: 'image/gif', webp: 'image/webp',
    };
    return new NextResponse(buffer, {
      headers: { 'Content-Type': mimeMap[ext] || 'image/jpeg', 'Cache-Control': 'private, max-age=3600' },
    });
  } catch {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
}
