import { NextResponse } from 'next/server';
import { getDb, PDFS_DIR } from '@/lib/db';
import { readFile } from 'fs/promises';
import path from 'path';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/download'>) {
  const { id } = await ctx.params;
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const buffer = await readFile(path.join(PDFS_DIR, pdf.filename));
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${encodeURIComponent(pdf.originalName)}"`,
    },
  });
}
