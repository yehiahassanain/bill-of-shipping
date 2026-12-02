import { NextResponse } from 'next/server';
import { getPdfById } from './db';
import { readStoredFile } from './storage';

/**
 * Serves a stored PDF either inline (for iframe preview) or as a download attachment.
 */
export async function servePdfResponse(
  id: string,
  disposition: 'inline' | 'attachment',
): Promise<NextResponse> {
  const pdf = await getPdfById(id);
  if (!pdf) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const stored = await readStoredFile('pdfs', pdf.filename, pdf.blobUrl);
  if (!stored) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  return new NextResponse(stored.data as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${encodeURIComponent(pdf.originalName)}"`,
    },
  });
}
