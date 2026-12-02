import { NextRequest, NextResponse } from 'next/server';
import { addNote, deleteNote, getPdfById, updateNote } from '@/lib/db';

export async function GET(_req: Request, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const pdf = await getPdfById(id);
  if (!pdf) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(pdf.notes);
}

export async function POST(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const { content } = (await request.json()) as { content: string };
  if (!content?.trim()) {
    return NextResponse.json({ error: 'Content required' }, { status: 400 });
  }
  const note = await addNote(id, content);
  if (!note) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(note, { status: 201 });
}

export async function PUT(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const { noteId, content } = (await request.json()) as { noteId: string; content: string };
  if (!content?.trim()) {
    return NextResponse.json({ error: 'Content required' }, { status: 400 });
  }
  const res = await updateNote(id, noteId, content);
  if (res.status !== 'ok') {
    const error = res.status === 'pdf_not_found' ? 'Not found' : 'Note not found';
    return NextResponse.json({ error }, { status: 404 });
  }
  return NextResponse.json(res.note);
}

export async function DELETE(request: NextRequest, ctx: RouteContext<'/api/pdfs/[id]/notes'>) {
  const { id } = await ctx.params;
  const noteId = new URL(request.url).searchParams.get('noteId');
  if (!noteId) {
    return NextResponse.json({ error: 'noteId is required' }, { status: 400 });
  }
  const status = await deleteNote(id, noteId);
  if (status === 'pdf_not_found') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (status === 'note_not_found') {
    return NextResponse.json({ error: 'Note not found' }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
