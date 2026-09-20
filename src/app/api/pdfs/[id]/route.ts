import { NextResponse } from 'next/server';
import { getDb, saveDb, PDFS_DIR, PHOTOS_DIR } from '@/lib/db';
import { unlink } from 'fs/promises';
import path from 'path';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]'>) {
  const { id } = await ctx.params;
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf);
}

export async function DELETE(_req: Request, ctx: RouteContext<'/api/pdfs/[id]'>) {
  const { id } = await ctx.params;
  const db = getDb();
  const idx = db.pdfs.findIndex((p) => p.id === id);
  if (idx === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const pdf = db.pdfs[idx];
  try { await unlink(path.join(PDFS_DIR, pdf.filename)); } catch {}
  for (const photo of pdf.photos) {
    try { await unlink(path.join(PHOTOS_DIR, photo.filename)); } catch {}
  }
  db.pdfs.splice(idx, 1);
  saveDb(db);
  return NextResponse.json({ success: true });
}
