import { Redis } from '@upstash/redis';

let redisClient: Redis | null = null;

function getRedisConfig(): { url: string; token: string } | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url, token };
}

export function isRedisEnabled(): boolean {
  return Boolean(getRedisConfig());
}

export function getRedis(): Redis {
  if (!redisClient) {
    const config = getRedisConfig();
    redisClient = config ? new Redis(config) : Redis.fromEnv();
  }
  return redisClient;
}
