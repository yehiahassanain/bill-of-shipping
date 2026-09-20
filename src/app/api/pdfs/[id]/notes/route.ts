import { NextRequest, NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/db';
import { randomUUID } from 'crypto';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf.notes);
}

export async function POST(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const { content } = await request.json() as { content: string };
  if (!content?.trim()) return NextResponse.json({ error: 'Content required' }, { status: 400 });
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const now = new Date().toISOString();
  const note = { id: randomUUID(), pdfId: id, content: content.trim(), createdAt: now, updatedAt: now };
  pdf.notes.push(note);
  pdf.updatedAt = now;
  saveDb(db);
  return NextResponse.json(note, { status: 201 });
}

export async function PUT(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const { noteId, content } = await request.json() as { noteId: string; content: string };
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const note = pdf.notes.find((n) => n.id === noteId);
  if (!note) return NextResponse.json({ error: 'Note not found' }, { status: 404 });
  const now = new Date().toISOString();
  note.content = content.trim();
  note.updatedAt = now;
  pdf.updatedAt = now;
  saveDb(db);
  return NextResponse.json(note);
}

export async function DELETE(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const noteId = new URL(request.url).searchParams.get('noteId');
  const db = getDb();
  const pdf = db.pdfs.find((p) => p.id === id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const idx = pdf.notes.findIndex((n) => n.id === noteId);
  if (idx === -1) return NextResponse.json({ error: 'Note not found' }, { status: 404 });
  pdf.notes.splice(idx, 1);
  pdf.updatedAt = new Date().toISOString();
  saveDb(db);
  return NextResponse.json({ success: true });
}
