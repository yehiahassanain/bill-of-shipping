import { NextRequest, NextResponse } from 'next/server';
import { getDb, saveDb } from '@/lib/db';
import { randomUUID } from 'crypto';

export async function GET() {
  const db = getDb();
  return NextResponse.json(db.categories);
}

export async function POST(request: NextRequest) {
  const { name, color } = await request.json() as { name: string; color?: string };
  if (!name?.trim()) {
    return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
  }
  const db = getDb();
  const category = {
    id: randomUUID(),
    name: name.trim(),
    color: color || '#4a8cc4',
    createdAt: new Date().toISOString(),
  };
  db.categories.push(category);
  saveDb(db);
  return NextResponse.json(category, { status: 201 });
}
