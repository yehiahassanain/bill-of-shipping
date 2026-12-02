import { NextResponse } from 'next/server';
import { deletePdf, getPdfById } from '@/lib/db';
import { deleteStoredFile } from '@/lib/storage';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]'>) {
  const { id } = await ctx.params;
  const pdf = await getPdfById(id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf);
}

export async function DELETE(_req: Request, ctx: RouteContext<'/api/pdfs/[id]'>) {
  try {
    const { id } = await ctx.params;
    const pdf = await deletePdf(id);
    if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    await Promise.all([
      deleteStoredFile('pdfs', pdf.filename, pdf.blobUrl),
      ...pdf.photos.map((photo) =>
        deleteStoredFile('photos', photo.filename, photo.blobUrl),
      ),
    ]);

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete PDF';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
