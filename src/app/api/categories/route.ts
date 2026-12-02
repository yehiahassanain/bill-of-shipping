import { NextRequest, NextResponse } from 'next/server';
import { addCategory, getCategories } from '@/lib/db';

export async function GET() {
  const categories = await getCategories();
  return NextResponse.json(categories);
}

export async function POST(request: NextRequest) {
  const { name, color } = (await request.json()) as { name: string; color?: string };
  if (!name?.trim()) {
    return NextResponse.json({ error: 'Category name is required' }, { status: 400 });
  }
  const category = await addCategory(name, color);
  return NextResponse.json(category, { status: 201 });
}
