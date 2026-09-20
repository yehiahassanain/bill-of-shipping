import { NextRequest, NextResponse } from 'next/server';
import { getDb, saveDb, PHOTOS_DIR } from '@/lib/db';
import { randomUUID } from 'crypto';
import { writeFile, unlink } from 'fs/promises';
import path from 'path';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  const { id } = await ctx.params;
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf.photos);
}

export async function POST(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  const { id } = await ctx.params;
  const formData = await request.formData();
  const file = formData.get('photo') as File | null;
  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const photoId = randomUUID();
  const ext = file.name.split('.').pop() || 'jpg';
  const filename = `${photoId}.${ext}`;
  await writeFile(path.join(PHOTOS_DIR, filename), Buffer.from(await file.arrayBuffer()));
  const photo = {
    id: photoId, pdfId: id, filename,
    originalName: file.name, mimeType: file.type, size: file.size,
    createdAt: new Date().toISOString(),
  };
  pdf.photos.push(photo);
  pdf.updatedAt = new Date().toISOString();
  saveDb(db);
  return NextResponse.json(photo, { status: 201 });
}

export async function DELETE(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  const { id } = await ctx.params;
  const photoId = new URL(request.url).searchParams.get('photoId');
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const idx = pdf.photos.findIndex((ph) => ph.id === photoId);
  if (idx === -1) return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
  try { await unlink(path.join(PHOTOS_DIR, pdf.photos[idx].filename)); } catch {}
  pdf.photos.splice(idx, 1);
  pdf.updatedAt = new Date().toISOString();
  saveDb(db);
  return NextResponse.json({ success: true });
}
