import fs from 'fs';
import path from 'path';
import { readFile, writeFile, unlink } from 'fs/promises';
import {
  put,
  get,
  del,
  list,
  BlobAccessError,
  type BlobAccessType,
  type ListBlobResultBlob,
  type PutBlobResult,
} from '@vercel/blob';
import { isRedisEnabled } from './redis-client';
import { deleteFileFromRedis, readFileFromRedis, uploadFileToRedis } from './redis-files';

export type FileKind = 'pdfs' | 'photos';

const UPLOADS_DIR = path.join(process.cwd(), 'data', 'uploads');
const BLOB_FOLDER_PREFIX = 'bill-of-shipping';

function getBlobToken(): string | undefined {
  const direct = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (direct) return direct;
  const prefixedKey = Object.keys(process.env).find((k) => k.endsWith('_READ_WRITE_TOKEN'));
  return prefixedKey ? process.env[prefixedKey]?.trim() : undefined;
}

function getBlobAuthOptions(): { token?: string } {
  const token = getBlobToken();
  return token ? { token } : {};
}

export function isBlobEnabled(): boolean {
  return Boolean(getBlobToken() || process.env.BLOB_STORE_ID);
}

function getPreferredBlobAccess(): BlobAccessType {
  return process.env.BLOB_ACCESS === 'private' ? 'private' : 'public';
}

function getOtherBlobAccess(access: BlobAccessType): BlobAccessType {
  return access === 'public' ? 'private' : 'public';
}

function getLocalFilePath(kind: FileKind, filename: string): string {
  const safeName = path.basename(filename);
  return path.join(UPLOADS_DIR, kind, safeName);
}

function getBlobPathname(kind: FileKind, filename: string): string {
  const safeName = path.basename(filename);
  return `${BLOB_FOLDER_PREFIX}/${kind}/${safeName}`;
}

function getLegacyBlobPathname(kind: FileKind, filename: string): string {
  const safeName = path.basename(filename);
  return `${kind}/${safeName}`;
}

function assertWritableOrRemote(): void {
  if (process.env.VERCEL && !isBlobEnabled() && !isRedisEnabled()) {
    throw new Error(
      'File storage is not configured for Vercel. Connect Upstash Redis or Vercel Blob in your project Storage settings.',
    );
  }
}

/**
 * Uploads any Buffer/string to Vercel Blob, automatically adapting to public or private stores.
 */
export async function putToVercelBlob(
  pathname: string,
  body: Buffer | string,
  contentType: string,
): Promise<PutBlobResult> {
  const preferred = getPreferredBlobAccess();
  const auth = getBlobAuthOptions();
  try {
    return await put(pathname, body, {
      ...auth,
      access: preferred,
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  } catch (err) {
    if (err instanceof BlobAccessError) {
      return await put(pathname, body, {
        ...auth,
        access: getOtherBlobAccess(preferred),
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
    }
    throw err;
  }
}

/**
 * Reads a blob stream from Vercel Blob by URL or pathname, handling public/private stores.
 */
export async function getFromVercelBlob(
  urlOrPathname: string,
): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string } | null> {
  const auth = getBlobAuthOptions();
  const isUrl = urlOrPathname.startsWith('http://') || urlOrPathname.startsWith('https://');
  const inferredAccess: BlobAccessType = isUrl
    ? urlOrPathname.includes('.private.blob.vercel-storage.com')
      ? 'private'
      : 'public'
    : getPreferredBlobAccess();

  try {
    const res = await get(urlOrPathname, { ...auth, access: inferredAccess });
    if (res && res.statusCode === 200) {
      return { stream: res.stream, contentType: res.blob.contentType };
    }
  } catch (err) {
    if (err instanceof BlobAccessError || !isUrl) {
      try {
        const fallbackRes = await get(urlOrPathname, {
          ...auth,
          access: getOtherBlobAccess(inferredAccess),
        });
        if (fallbackRes && fallbackRes.statusCode === 200) {
          return { stream: fallbackRes.stream, contentType: fallbackRes.blob.contentType };
        }
      } catch {
        return null;
      }
    }
  }

  return null;
}

/**
 * Lists all blobs matching a prefix, paginating through all cursors.
 */
export async function listBlobsAll(prefix: string): Promise<ListBlobResultBlob[]> {
  const auth = getBlobAuthOptions();
  const all: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ ...auth, prefix, cursor, limit: 1000 });
    all.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return all;
}

/**
 * Reads and parses a JSON object stored in Vercel Blob.
 */
export async function readBlobJson<T>(urlOrPathname: string): Promise<T | null> {
  const res = await getFromVercelBlob(urlOrPathname);
  if (!res) return null;
  return (await new Response(res.stream).json()) as T;
}

/**
 * Deletes one or more blob URLs/pathnames, ignoring missing-blob errors.
 */
export async function deleteBlobs(urlsOrPathnames: string[]): Promise<void> {
  if (urlsOrPathnames.length === 0) return;
  try {
    await del(urlsOrPathnames, getBlobAuthOptions());
  } catch {
    // Ignore missing blobs
  }
}

/**
 * Stores a PDF or photo buffer in Vercel Blob (if configured), Upstash Redis (if configured), or local disk in dev.
 */
export async function uploadStoredFile(
  kind: FileKind,
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ blobUrl?: string }> {
  if (isBlobEnabled()) {
    const result = await putToVercelBlob(getBlobPathname(kind, filename), buffer, contentType);
    return { blobUrl: result.url };
  }

  if (isRedisEnabled()) {
    await uploadFileToRedis(kind, filename, buffer, contentType);
    return {};
  }

  assertWritableOrRemote();

  const filePath = getLocalFilePath(kind, filename);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
  }
  await writeFile(filePath, buffer);
  return {};
}

/**
 * Reads a stored PDF or photo from Vercel Blob, Upstash Redis, or local disk.
 */
export async function readStoredFile(
  kind: FileKind,
  filename: string,
  blobUrl?: string,
): Promise<{ data: ReadableStream<Uint8Array> | Buffer; contentType?: string } | null> {
  if (isBlobEnabled()) {
    const target = blobUrl || getBlobPathname(kind, filename);
    const res = await getFromVercelBlob(target);
    if (res) {
      return { data: res.stream, contentType: res.contentType };
    }
    if (!blobUrl) {
      const legacyRes = await getFromVercelBlob(getLegacyBlobPathname(kind, filename));
      if (legacyRes) {
        return { data: legacyRes.stream, contentType: legacyRes.contentType };
      }
    }
  }

  if (isRedisEnabled()) {
    const redisFile = await readFileFromRedis(kind, filename);
    if (redisFile) {
      return redisFile;
    }
  }

  const localPath = getLocalFilePath(kind, filename);
  try {
    const buffer = await readFile(localPath);
    return { data: buffer };
  } catch {
    return null;
  }
}

/**
 * Deletes a stored PDF or photo from Vercel Blob, Upstash Redis, and/or local disk.
 */
export async function deleteStoredFile(
  kind: FileKind,
  filename: string,
  blobUrl?: string,
): Promise<void> {
  if (isBlobEnabled()) {
    await deleteBlobs([blobUrl || getBlobPathname(kind, filename)]);
  }

  if (isRedisEnabled()) {
    await deleteFileFromRedis(kind, filename);
  }

  if (!process.env.VERCEL) {
    try {
      await unlink(getLocalFilePath(kind, filename));
    } catch {
      // Ignore missing local files
    }
  }
}
