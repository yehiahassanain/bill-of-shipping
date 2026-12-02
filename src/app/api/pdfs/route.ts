import { NextRequest, NextResponse } from 'next/server';
import { createPdf, getPdfs } from '@/lib/db';
import { uploadStoredFile } from '@/lib/storage';
import { randomUUID } from 'crypto';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get('category');
    const pdfs = await getPdfs(categoryId);
    return NextResponse.json(pdfs);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load PDFs';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const categoryId = formData.get('categoryId') as string | null;
    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return NextResponse.json({ error: 'Only PDF files are allowed' }, { status: 400 });
    }

    const id = randomUUID();
    const filename = `${id}.pdf`;
    const bytes = await file.arrayBuffer();
    const { blobUrl } = await uploadStoredFile(
      'pdfs',
      filename,
      Buffer.from(bytes),
      'application/pdf',
    );

    const now = new Date().toISOString();
    const pdf = await createPdf({
      id,
      filename,
      originalName: file.name,
      size: file.size,
      categoryId: categoryId || null,
      ...(blobUrl ? { blobUrl } : {}),
      notes: [],
      photos: [],
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(pdf, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to upload PDF';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
