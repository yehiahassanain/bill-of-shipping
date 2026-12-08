import path from 'path';
import { getRedis } from './redis-client';
import type { FileKind } from './storage';

// 450 KB raw -> ~600 KB base64, safely below Upstash's 1 MB REST request limit per key.
const CHUNK_SIZE = 450 * 1024;

interface RedisFileMeta {
  chunks: number;
  contentType: string;
  size: number;
}

function filePrefix(kind: FileKind, filename: string): string {
  const safeName = path.basename(filename);
  return `bos:file:${kind}:${safeName}`;
}

function metaKey(prefix: string): string {
  return `${prefix}:meta`;
}

function chunkKey(prefix: string, index: number): string {
  return `${prefix}:chunk:${index}`;
}

/**
 * Stores a binary file in Upstash Redis split into base64 chunks.
 */
export async function uploadFileToRedis(
  kind: FileKind,
  filename: string,
  buffer: Buffer,
  contentType: string,
): Promise<void> {
  const redis = getRedis();
  const prefix = filePrefix(kind, filename);
  const totalChunks = Math.max(1, Math.ceil(buffer.length / CHUNK_SIZE));

  const chunkWrites: Promise<unknown>[] = [];
  for (let i = 0; i < totalChunks; i++) {
    const slice = buffer.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    chunkWrites.push(redis.set(chunkKey(prefix, i), `b64:${slice.toString('base64')}`));
  }

  await Promise.all(chunkWrites);
  const meta: RedisFileMeta = {
    chunks: totalChunks,
    contentType,
    size: buffer.length,
  };
  await redis.set(metaKey(prefix), meta);
}

/**
 * Reads a chunked file back from Upstash Redis.
 */
export async function readFileFromRedis(
  kind: FileKind,
  filename: string,
): Promise<{ data: Buffer; contentType: string } | null> {
  const redis = getRedis();
  const prefix = filePrefix(kind, filename);
  const meta = await redis.get<RedisFileMeta>(metaKey(prefix));
  if (!meta || meta.chunks <= 0) return null;

  const chunkReads = Array.from({ length: meta.chunks }, (_, i) =>
    redis.get<string>(chunkKey(prefix, i)),
  );
  const encodedChunks = await Promise.all(chunkReads);
  if (encodedChunks.some((c) => typeof c !== 'string')) return null;

  const buffers = encodedChunks.map((raw) => {
    const b64 = raw!.startsWith('b64:') ? raw!.slice(4) : raw!;
    return Buffer.from(b64, 'base64');
  });

  return {
    data: Buffer.concat(buffers),
    contentType: meta.contentType,
  };
}

/**
 * Deletes a chunked file and its metadata from Upstash Redis.
 */
export async function deleteFileFromRedis(kind: FileKind, filename: string): Promise<void> {
  const redis = getRedis();
  const prefix = filePrefix(kind, filename);
  const mKey = metaKey(prefix);
  const meta = await redis.get<RedisFileMeta>(mKey);

  const keys = [mKey];
  const chunkCount = meta?.chunks ?? 0;
  for (let i = 0; i < chunkCount; i++) {
    keys.push(chunkKey(prefix, i));
  }

  await redis.del(...keys);
}
