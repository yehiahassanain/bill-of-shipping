import { NextRequest, NextResponse } from 'next/server';
import { addPhoto, deletePhoto, getPdfById } from '@/lib/db';
import { deleteStoredFile, uploadStoredFile } from '@/lib/storage';
import { randomUUID } from 'crypto';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  const { id } = await ctx.params;
  const pdf = await getPdfById(id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf.photos);
}

export async function POST(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  try {
    const { id } = await ctx.params;
    const formData = await request.formData();
    const file = formData.get('photo') as File | null;
    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

    const existingPdf = await getPdfById(id);
    if (!existingPdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const photoId = randomUUID();
    const rawExt = file.name.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
    const filename = `${photoId}.${rawExt}`;
    const contentType = file.type || 'image/jpeg';

    const { blobUrl } = await uploadStoredFile(
      'photos',
      filename,
      Buffer.from(await file.arrayBuffer()),
      contentType,
    );

    const photo = {
      id: photoId,
      pdfId: id,
      filename,
      originalName: file.name,
      mimeType: contentType,
      size: file.size,
      ...(blobUrl ? { blobUrl } : {}),
      createdAt: new Date().toISOString(),
    };

    const saved = await addPhoto(id, photo);
    if (!saved) {
      await deleteStoredFile('photos', filename, blobUrl);
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    return NextResponse.json(saved, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/photos'>) {
  try {
    const { id } = await ctx.params;
    const photoId = new URL(request.url).searchParams.get('photoId');
    if (!photoId) {
      return NextResponse.json({ error: 'photoId is required' }, { status: 400 });
    }

    const res = await deletePhoto(id, photoId);
    if (res.status !== 'ok') {
      const error = res.status === 'pdf_not_found' ? 'Not found' : 'Photo not found';
      return NextResponse.json({ error }, { status: 404 });
    }

    await deleteStoredFile('photos', res.photo.filename, res.photo.blobUrl);
    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete photo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
