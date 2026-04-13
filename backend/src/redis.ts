import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

export interface PriceData {
  asset: string;
  price: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  timestamp: number;
}

export interface OrderbookLevel {
  price: number;
  size: number;
  total: number;
}

export interface OrderbookData {
  asset: string;
  bids: OrderbookLevel[];
  asks: OrderbookLevel[];
  spread: number;
  spreadPct: number;
  timestamp: number;
}

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

export const redisClient = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
  retryStrategy(times: number): number | null {
    if (times > 10) {
      console.error('[Redis] Max reconnect attempts reached');
      return null;
    }
    return Math.min(times * 200, 3000);
  },
});

redisClient.on('connect', () => console.log('[Redis] Connected'));
redisClient.on('error', (err: Error) => console.error('[Redis] Error:', err.message));
redisClient.on('reconnecting', () => console.log('[Redis] Reconnecting...'));

// ── Price cache ───────────────────────────────────────────────────────────────

export async function cachePrice(asset: string, data: PriceData): Promise<void> {
  const key = `price:${asset.toUpperCase()}`;
  await redisClient.setex(key, 5, JSON.stringify(data));
}

export async function getCachedPrice(asset: string): Promise<PriceData | null> {
  const key = `price:${asset.toUpperCase()}`;
  const raw = await redisClient.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PriceData;
  } catch {
    return null;
  }
}

// ── Orderbook cache ───────────────────────────────────────────────────────────

export async function cacheOrderbook(asset: string, data: OrderbookData): Promise<void> {
  const key = `orderbook:${asset.toUpperCase()}`;
  await redisClient.setex(key, 2, JSON.stringify(data));
}

export async function getCachedOrderbook(asset: string): Promise<OrderbookData | null> {
  const key = `orderbook:${asset.toUpperCase()}`;
  const raw = await redisClient.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OrderbookData;
  } catch {
    return null;
  }
}

// ── News deduplication ────────────────────────────────────────────────────────

export async function hashExists(hash: string): Promise<boolean> {
  const key = `news:hash:${hash}`;
  const result = await redisClient.exists(key);
  return result === 1;
}

export async function setHash(hash: string): Promise<void> {
  const key = `news:hash:${hash}`;
  await redisClient.setex(key, 86400, '1'); // TTL 24h
}

// ── News analysis cache ───────────────────────────────────────────────────────

export async function cacheNewsAnalysis(hash: string, analysis: unknown): Promise<void> {
  const key = `news:analysis:${hash}`;
  await redisClient.setex(key, 14400, JSON.stringify(analysis)); // TTL 4h
}

export async function getNewsAnalysis(hash: string): Promise<unknown | null> {
  const key = `news:analysis:${hash}`;
  const raw = await redisClient.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// ── Generic helpers ───────────────────────────────────────────────────────────

export async function increment(key: string, ttlSeconds?: number): Promise<number> {
  const val = await redisClient.incr(key);
  if (ttlSeconds && val === 1) {
    await redisClient.expire(key, ttlSeconds);
  }
  return val;
}

export async function setWithTTL(key: string, value: string, ttlSeconds: number): Promise<void> {
  await redisClient.setex(key, ttlSeconds, value);
}

export async function getKey(key: string): Promise<string | null> {
  return redisClient.get(key);
}

export async function deleteKey(key: string): Promise<void> {
  await redisClient.del(key);
}

export default redisClient;
