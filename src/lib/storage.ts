import fs from 'fs';
import path from 'path';
import { readFile, writeFile, unlink } from 'fs/promises';
import { put, get, del, BlobAccessError, type BlobAccessType } from '@vercel/blob';

export type FileKind = 'pdfs' | 'photos';

const UPLOADS_DIR = path.join(process.cwd(), 'data', 'uploads');

export function isBlobEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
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
  return `${kind}/${safeName}`;
}

function assertWritableOrBlob(): void {
  if (process.env.VERCEL && !isBlobEnabled()) {
    throw new Error(
      'Vercel Blob is not configured. Connect a Vercel Blob store in your project Storage settings (BLOB_READ_WRITE_TOKEN is missing).',
    );
  }
}

/**
 * Stores a PDF or photo buffer in Vercel Blob (when configured) or on local disk during development.
 */
export async function uploadStoredFile(
  kind: FileKind,
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<{ blobUrl?: string }> {
  if (isBlobEnabled()) {
    const pathname = getBlobPathname(kind, filename);
    const preferred = getPreferredBlobAccess();
    try {
      const result = await put(pathname, buffer, {
        access: preferred,
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return { blobUrl: result.url };
    } catch (err) {
      if (err instanceof BlobAccessError) {
        const result = await put(pathname, buffer, {
          access: getOtherBlobAccess(preferred),
          contentType,
          addRandomSuffix: false,
          allowOverwrite: true,
        });
        return { blobUrl: result.url };
      }
      throw err;
    }
  }

  assertWritableOrBlob();

  const filePath = getLocalFilePath(kind, filename);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  await writeFile(filePath, buffer);
  return {};
}

/**
 * Reads a stored PDF or photo from Vercel Blob (by blobUrl or pathname) or falls back to local disk.
 */
export async function readStoredFile(
  kind: FileKind,
  filename: string,
  blobUrl?: string,
): Promise<{ data: ReadableStream<Uint8Array> | Buffer; contentType?: string } | null> {
  if (isBlobEnabled()) {
    const target = blobUrl || getBlobPathname(kind, filename);
    const inferredAccess: BlobAccessType = blobUrl
      ? blobUrl.includes('.private.blob.vercel-storage.com')
        ? 'private'
        : 'public'
      : getPreferredBlobAccess();

    try {
      const res = await get(target, { access: inferredAccess });
      if (res && res.statusCode === 200) {
        return { data: res.stream, contentType: res.blob.contentType };
      }
    } catch (err) {
      if (err instanceof BlobAccessError || !blobUrl) {
        try {
          const fallbackRes = await get(target, { access: getOtherBlobAccess(inferredAccess) });
          if (fallbackRes && fallbackRes.statusCode === 200) {
            return { data: fallbackRes.stream, contentType: fallbackRes.blob.contentType };
          }
        } catch {
          // Fall through to local file check (handles pre-existing repo files in data/uploads)
        }
      }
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
 * Deletes a stored PDF or photo from Vercel Blob and/or local disk.
 */
export async function deleteStoredFile(
  kind: FileKind,
  filename: string,
  blobUrl?: string,
): Promise<void> {
  if (isBlobEnabled()) {
    try {
      await del(blobUrl || getBlobPathname(kind, filename));
    } catch {
      // Ignore if blob does not exist or was a pre-existing local-only file
    }
  }

  if (!process.env.VERCEL) {
    try {
      await unlink(getLocalFilePath(kind, filename));
    } catch {
      // Ignore missing local files
    }
  }
}
