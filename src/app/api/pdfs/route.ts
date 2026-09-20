import { NextRequest, NextResponse } from 'next/server';
import { getDb, saveDb, PDFS_DIR } from '@/lib/db';
import { randomUUID } from 'crypto';
import { writeFile } from 'fs/promises';
import path from 'path';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get('category');
  const db = getDb();
  let pdfs = db.pdfs;
  if (categoryId && categoryId !== 'all') {
    pdfs = pdfs.filter((p) => p.categoryId === categoryId);
  }
  pdfs = [...pdfs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return NextResponse.json(pdfs);
}

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const categoryId = formData.get('categoryId') as string | null;
  if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  if (file.type !== 'application/pdf') {
    return NextResponse.json({ error: 'Only PDF files are allowed' }, { status: 400 });
  }
  const id = randomUUID();
  const filename = `${id}.pdf`;
  const bytes = await file.arrayBuffer();
  await writeFile(path.join(PDFS_DIR, filename), Buffer.from(bytes));
  const db = getDb();
  const now = new Date().toISOString();
  const pdf = {
    id, filename,
    originalName: file.name,
    size: file.size,
    categoryId: categoryId || null,
    notes: [], photos: [],
    createdAt: now, updatedAt: now,
  };
  db.pdfs.push(pdf);
  saveDb(db);
  return NextResponse.json(pdf, { status: 201 });
}
