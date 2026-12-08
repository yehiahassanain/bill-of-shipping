import { randomUUID } from 'crypto';
import type { ListBlobResultBlob } from '@vercel/blob';
import type { Category, Database, PDF } from './types';
import { deleteBlobs, listBlobsAll, putToVercelBlob, readBlobJson } from './storage';

const META_SEEDED_PREFIX = 'meta/seeded/';
const META_CATEGORIES_PREFIX = 'meta/categories/';
const META_PDFS_PREFIX = 'meta/pdfs/';

let blobSeedPromise: Promise<void> | null = null;

function newestBlob(blobs: ListBlobResultBlob[]): ListBlobResultBlob | null {
  if (blobs.length === 0) return null;
  return [...blobs].sort((a, b) => {
    const timeDiff = b.uploadedAt.getTime() - a.uploadedAt.getTime();
    return timeDiff !== 0 ? timeDiff : b.pathname.localeCompare(a.pathname);
  })[0];
}

/**
 * Writes a versioned JSON blob under `prefix`, then deletes older versions under the same prefix.
 * Versioned pathnames prevent CDN cache staleness even on public Blob stores.
 */
async function replaceJsonBlob(prefix: string, data: unknown): Promise<void> {
  const existing = await listBlobsAll(prefix);
  const versionedPath = `${prefix}${Date.now()}-${randomUUID().slice(0, 8)}.json`;
  await putToVercelBlob(versionedPath, JSON.stringify(data), 'application/json');
  if (existing.length > 0) {
    await deleteBlobs(existing.map((b) => b.url));
  }
}

export async function ensureBlobSeeded(
  readLocalSeedData: () => Database | null,
  buildDefaultCategories: () => Category[],
): Promise<void> {
  if (blobSeedPromise) return blobSeedPromise;

  blobSeedPromise = (async () => {
    const seeded = await listBlobsAll(META_SEEDED_PREFIX);
    if (seeded.length > 0) return;

    const [existingCats, existingPdfs] = await Promise.all([
      listBlobsAll(META_CATEGORIES_PREFIX),
      listBlobsAll(META_PDFS_PREFIX),
    ]);
    const localSeed = readLocalSeedData();

    if (existingCats.length === 0) {
      const categories =
        localSeed?.categories && localSeed.categories.length > 0
          ? localSeed.categories
          : buildDefaultCategories();
      await replaceJsonBlob(META_CATEGORIES_PREFIX, categories);
    }

    if (existingPdfs.length === 0 && localSeed?.pdfs && localSeed.pdfs.length > 0) {
      await Promise.all(
        localSeed.pdfs.map((pdf) => replaceJsonBlob(`${META_PDFS_PREFIX}${pdf.id}/`, pdf)),
      );
    }

    await putToVercelBlob(
      `${META_SEEDED_PREFIX}done.json`,
      JSON.stringify({ seededAt: new Date().toISOString() }),
      'application/json',
    );
  })().finally(() => {
    blobSeedPromise = null;
  });

  return blobSeedPromise;
}

export async function getCategoriesFromBlob(): Promise<Category[]> {
  const blobs = await listBlobsAll(META_CATEGORIES_PREFIX);
  const latest = newestBlob(blobs);
  if (!latest) return [];
  return (await readBlobJson<Category[]>(latest.url)) ?? [];
}

export async function saveCategoriesToBlob(categories: Category[]): Promise<void> {
  await replaceJsonBlob(META_CATEGORIES_PREFIX, categories);
}

export async function getPdfsFromBlob(): Promise<PDF[]> {
  const blobs = await listBlobsAll(META_PDFS_PREFIX);
  const latestByPdfId = new Map<string, ListBlobResultBlob>();

  for (const blob of blobs) {
    const rest = blob.pathname.slice(META_PDFS_PREFIX.length);
    const pdfId = rest.split('/')[0];
    if (!pdfId) continue;
    const current = latestByPdfId.get(pdfId);
    if (
      !current ||
      blob.uploadedAt.getTime() > current.uploadedAt.getTime() ||
      (blob.uploadedAt.getTime() === current.uploadedAt.getTime() &&
        blob.pathname.localeCompare(current.pathname) > 0)
    ) {
      latestByPdfId.set(pdfId, blob);
    }
  }

  const results = await Promise.all(
    Array.from(latestByPdfId.values()).map((b) => readBlobJson<PDF>(b.url)),
  );
  return results.filter((p): p is PDF => p !== null);
}

export async function getPdfFromBlob(id: string): Promise<PDF | null> {
  const blobs = await listBlobsAll(`${META_PDFS_PREFIX}${id}/`);
  const latest = newestBlob(blobs);
  if (!latest) return null;
  return await readBlobJson<PDF>(latest.url);
}

export async function savePdfToBlob(pdf: PDF): Promise<void> {
  await replaceJsonBlob(`${META_PDFS_PREFIX}${pdf.id}/`, pdf);
}

export async function deletePdfFromBlob(id: string): Promise<PDF | null> {
  const prefix = `${META_PDFS_PREFIX}${id}/`;
  const blobs = await listBlobsAll(prefix);
  const latest = newestBlob(blobs);
  if (!latest) return null;
  const pdf = await readBlobJson<PDF>(latest.url);
  await deleteBlobs(blobs.map((b) => b.url));
  return pdf;
}
