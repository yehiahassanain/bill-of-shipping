import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { Database } from './types';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const PDFS_DIR = path.join(DATA_DIR, 'uploads', 'pdfs');
export const PHOTOS_DIR = path.join(DATA_DIR, 'uploads', 'photos');

const DEFAULT_CATEGORIES = [
  { name: 'Amazon',   color: '#FF9900' },
  { name: 'Aramex',   color: '#E8392B' },
  { name: 'Jumia',    color: '#F86F03' },
  { name: 'Raneen',   color: '#00A8E8' },
  { name: 'Noon',     color: '#FEDC00' },
  { name: 'Homzmart', color: '#2ECC71' },
];

function ensureDirs() {
  [DATA_DIR, PDFS_DIR, PHOTOS_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}

export function getDb(): Database {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial: Database = { categories: [], pdfs: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')) as Database;
}

export function saveDb(db: Database): void {
  ensureDirs();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

export function seedCategoriesIfEmpty(): void {
  const db = getDb();
  if (db.categories.length === 0) {
    const now = new Date().toISOString();
    db.categories = DEFAULT_CATEGORIES.map((cat) => ({
      id: randomUUID(),
      name: cat.name,
      color: cat.color,
      createdAt: now,
    }));
    saveDb(db);
  }
}
