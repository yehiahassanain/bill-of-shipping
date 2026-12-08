import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { Redis } from '@upstash/redis';
import type { Category, Database, Note, PDF, Photo } from './types';
import { isBlobEnabled } from './storage';
import {
  deletePdfFromBlob,
  ensureBlobSeeded,
  getCategoriesFromBlob,
  getPdfFromBlob,
  getPdfsFromBlob,
  saveCategoriesToBlob,
  savePdfToBlob,
} from './blob-db';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PDFS_DIR = path.join(DATA_DIR, 'uploads', 'pdfs');
const PHOTOS_DIR = path.join(DATA_DIR, 'uploads', 'photos');

const REDIS_SEEDED_KEY = 'bos:seeded';
const REDIS_CATEGORIES_KEY = 'bos:categories';
const REDIS_PDFS_HASH_KEY = 'bos:pdfs';

const DEFAULT_CATEGORIES = [
  { name: 'Amazon',   color: '#FF9900' },
  { name: 'Aramex',   color: '#E8392B' },
  { name: 'Jumia',    color: '#F86F03' },
  { name: 'Raneen',   color: '#00A8E8' },
  { name: 'Noon',     color: '#FEDC00' },
  { name: 'Homzmart', color: '#2ECC71' },
];

type BackendMode = 'redis' | 'blob' | 'local';

let redisClient: Redis | null = null;
let seedPromise: Promise<void> | null = null;

function getRedisConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isRedisEnabled(): boolean {
  return Boolean(getRedisConfig());
}

function getRedis(): Redis {
  if (!redisClient) {
    const config = getRedisConfig();
    redisClient = config ? new Redis(config) : Redis.fromEnv();
  }
  return redisClient;
}

function getBackendMode(): BackendMode {
  if (isRedisEnabled()) return 'redis';
  if (isBlobEnabled()) return 'blob';
  if (!process.env.VERCEL) return 'local';

  if (process.env.REDIS_URL) {
    throw new Error(
      'Found REDIS_URL (TCP Redis), which is not supported directly. Connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) or Upstash Redis (UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN) in Vercel Storage and redeploy.',
    );
  }
  throw new Error(
    'Storage is not configured for Vercel. Connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) in Vercel Storage and redeploy.',
  );
}

function buildDefaultCategories(): Category[] {
  const now = new Date().toISOString();
  return DEFAULT_CATEGORIES.map((cat) => ({
    id: randomUUID(),
    name: cat.name,
    color: cat.color,
    createdAt: now,
  }));
}

function readLocalSeedData(): Database | null {
  try {
    if (!fs.existsSync(DB_FILE)) return null;
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as Database;
  } catch {
    return null;
  }
}

function ensureLocalDirs(): void {
  if (!fs.existsSync(/*turbopackIgnore: true*/ PDFS_DIR)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ PDFS_DIR, { recursive: true });
  }
  if (!fs.existsSync(/*turbopackIgnore: true*/ PHOTOS_DIR)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ PHOTOS_DIR, { recursive: true });
  }
}

function readLocalDb(): Database {
  ensureLocalDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial: Database = { categories: buildDefaultCategories(), pdfs: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as Database;
  if (db.categories.length === 0) {
    db.categories = buildDefaultCategories();
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  }
  return db;
}

function writeLocalDb(db: Database): void {
  ensureLocalDirs();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

async function ensureRedisSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const redis = getRedis();
    const seeded = await redis.get<string>(REDIS_SEEDED_KEY);
    if (seeded) return;

    const existingCategories = await redis.get<Category[]>(REDIS_CATEGORIES_KEY);
    const existingPdfCount = await redis.hlen(REDIS_PDFS_HASH_KEY);
    const localSeed = readLocalSeedData();

    if (!existingCategories || existingCategories.length === 0) {
      const categories =
        localSeed?.categories && localSeed.categories.length > 0
          ? localSeed.categories
          : buildDefaultCategories();
      await redis.set(REDIS_CATEGORIES_KEY, categories);
    }

    if (existingPdfCount === 0 && localSeed?.pdfs && localSeed.pdfs.length > 0) {
      const entries: Record<string, PDF> = {};
      for (const pdf of localSeed.pdfs) {
        entries[pdf.id] = pdf;
      }
      await redis.hset(REDIS_PDFS_HASH_KEY, entries);
    }

    await redis.set(REDIS_SEEDED_KEY, '1');
  })().finally(() => {
    seedPromise = null;
  });

  return seedPromise;
}

async function ensureBackendReady(): Promise<BackendMode> {
  const mode = getBackendMode();
  if (mode === 'redis') {
    await ensureRedisSeeded();
  } else if (mode === 'blob') {
    await ensureBlobSeeded(readLocalSeedData, buildDefaultCategories);
  }
  return mode;
}

/**
 * Loads a single PDF record, applies a mutator callback, and persists the updated PDF.
 */
async function mutatePdf<T>(
  pdfId: string,
  mutator: (pdf: PDF) => { save: boolean; result: T },
): Promise<{ found: false } | { found: true; result: T }> {
  const mode = await ensureBackendReady();

  if (mode === 'redis') {
    const redis = getRedis();
    const pdf = await redis.hget<PDF>(REDIS_PDFS_HASH_KEY, pdfId);
    if (!pdf) return { found: false };
    const { save, result } = mutator(pdf);
    if (save) {
      await redis.hset(REDIS_PDFS_HASH_KEY, { [pdfId]: pdf });
    }
    return { found: true, result };
  }

  if (mode === 'blob') {
    const pdf = await getPdfFromBlob(pdfId);
    if (!pdf) return { found: false };
    const { save, result } = mutator(pdf);
    if (save) {
      await savePdfToBlob(pdf);
    }
    return { found: true, result };
  }

  const db = readLocalDb();
  const pdf = db.pdfs.find((p) => p.id === pdfId);
  if (!pdf) return { found: false };
  const { save, result } = mutator(pdf);
  if (save) {
    writeLocalDb(db);
  }
  return { found: true, result };
}

export async function seedCategoriesIfEmpty(): Promise<void> {
  const mode = await ensureBackendReady();
  if (mode === 'local') {
    readLocalDb();
  }
}

export async function getCategories(): Promise<Category[]> {
  const mode = await ensureBackendReady();
  if (mode === 'redis') {
    return (await getRedis().get<Category[]>(REDIS_CATEGORIES_KEY)) ?? [];
  }
  if (mode === 'blob') {
    return await getCategoriesFromBlob();
  }
  return readLocalDb().categories;
}

export async function addCategory(name: string, color?: string): Promise<Category> {
  const mode = await ensureBackendReady();
  const category: Category = {
    id: randomUUID(),
    name: name.trim(),
    color: color || '#4a8cc4',
    createdAt: new Date().toISOString(),
  };

  if (mode === 'redis') {
    const redis = getRedis();
    const categories = (await redis.get<Category[]>(REDIS_CATEGORIES_KEY)) ?? [];
    categories.push(category);
    await redis.set(REDIS_CATEGORIES_KEY, categories);
    return category;
  }

  if (mode === 'blob') {
    const categories = await getCategoriesFromBlob();
    categories.push(category);
    await saveCategoriesToBlob(categories);
    return category;
  }

  const db = readLocalDb();
  db.categories.push(category);
  writeLocalDb(db);
  return category;
}

export async function getPdfs(categoryId?: string | null): Promise<PDF[]> {
  const mode = await ensureBackendReady();
  let pdfs: PDF[];

  if (mode === 'redis') {
    const map = await getRedis().hgetall<Record<string, PDF>>(REDIS_PDFS_HASH_KEY);
    pdfs = map ? Object.values(map) : [];
  } else if (mode === 'blob') {
    pdfs = await getPdfsFromBlob();
  } else {
    pdfs = readLocalDb().pdfs;
  }

  if (categoryId && categoryId !== 'all') {
    pdfs = pdfs.filter((p) => p.categoryId === categoryId);
  }
  return [...pdfs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function getPdfById(id: string): Promise<PDF | null> {
  const mode = await ensureBackendReady();
  if (mode === 'redis') {
    return (await getRedis().hget<PDF>(REDIS_PDFS_HASH_KEY, id)) ?? null;
  }
  if (mode === 'blob') {
    return await getPdfFromBlob(id);
  }
  return readLocalDb().pdfs.find((p) => p.id === id) ?? null;
}

export async function createPdf(pdf: PDF): Promise<PDF> {
  const mode = await ensureBackendReady();
  if (mode === 'redis') {
    await getRedis().hset(REDIS_PDFS_HASH_KEY, { [pdf.id]: pdf });
    return pdf;
  }
  if (mode === 'blob') {
    await savePdfToBlob(pdf);
    return pdf;
  }
  const db = readLocalDb();
  db.pdfs.push(pdf);
  writeLocalDb(db);
  return pdf;
}

export async function deletePdf(id: string): Promise<PDF | null> {
  const mode = await ensureBackendReady();
  if (mode === 'redis') {
    const redis = getRedis();
    const pdf = await redis.hget<PDF>(REDIS_PDFS_HASH_KEY, id);
    if (!pdf) return null;
    await redis.hdel(REDIS_PDFS_HASH_KEY, id);
    return pdf;
  }
  if (mode === 'blob') {
    return await deletePdfFromBlob(id);
  }

  const db = readLocalDb();
  const idx = db.pdfs.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const [removed] = db.pdfs.splice(idx, 1);
  writeLocalDb(db);
  return removed;
}

export async function addNote(pdfId: string, content: string): Promise<Note | null> {
  const now = new Date().toISOString();
  const note: Note = {
    id: randomUUID(),
    pdfId,
    content: content.trim(),
    createdAt: now,
    updatedAt: now,
  };

  const res = await mutatePdf(pdfId, (pdf) => {
    pdf.notes.push(note);
    pdf.updatedAt = now;
    return { save: true, result: note };
  });
  return res.found ? res.result : null;
}

export async function updateNote(
  pdfId: string,
  noteId: string,
  content: string,
): Promise<{ status: 'ok'; note: Note } | { status: 'pdf_not_found' | 'note_not_found' }> {
  const now = new Date().toISOString();
  const res = await mutatePdf<Note | null>(pdfId, (pdf) => {
    const note = pdf.notes.find((n) => n.id === noteId);
    if (!note) return { save: false, result: null };
    note.content = content.trim();
    note.updatedAt = now;
    pdf.updatedAt = now;
    return { save: true, result: note };
  });

  if (!res.found) return { status: 'pdf_not_found' };
  if (!res.result) return { status: 'note_not_found' };
  return { status: 'ok', note: res.result };
}

export async function deleteNote(
  pdfId: string,
  noteId: string,
): Promise<'ok' | 'pdf_not_found' | 'note_not_found'> {
  const res = await mutatePdf<boolean>(pdfId, (pdf) => {
    const idx = pdf.notes.findIndex((n) => n.id === noteId);
    if (idx === -1) return { save: false, result: false };
    pdf.notes.splice(idx, 1);
    pdf.updatedAt = new Date().toISOString();
    return { save: true, result: true };
  });

  if (!res.found) return 'pdf_not_found';
  return res.result ? 'ok' : 'note_not_found';
}

export async function addPhoto(pdfId: string, photo: Photo): Promise<Photo | null> {
  const res = await mutatePdf(pdfId, (pdf) => {
    pdf.photos.push(photo);
    pdf.updatedAt = photo.createdAt;
    return { save: true, result: photo };
  });
  return res.found ? res.result : null;
}

export async function deletePhoto(
  pdfId: string,
  photoId: string,
): Promise<{ status: 'ok'; photo: Photo } | { status: 'pdf_not_found' | 'photo_not_found' }> {
  const res = await mutatePdf<Photo | null>(pdfId, (pdf) => {
    const idx = pdf.photos.findIndex((ph) => ph.id === photoId);
    if (idx === -1) return { save: false, result: null };
    const [photo] = pdf.photos.splice(idx, 1);
    pdf.updatedAt = new Date().toISOString();
    return { save: true, result: photo };
  });

  if (!res.found) return { status: 'pdf_not_found' };
  if (!res.result) return { status: 'photo_not_found' };
  return { status: 'ok', photo: res.result };
}

export async function findPhotoByFilename(filename: string): Promise<Photo | null> {
  const pdfs = await getPdfs();
  for (const pdf of pdfs) {
    const match = pdf.photos.find((ph) => ph.filename === filename);
    if (match) return match;
  }
  return null;
}
