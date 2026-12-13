import Redis from 'ioredis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

/**
 * Store fallback di memori saat REDIS_URL tidak diisi (memudahkan development lokal).
 * Untuk production atau mode antrean "war tiket", gunakan Redis sungguhan.
 */
class InMemoryCache {
  constructor() {
    this.store = new Map();
    this.locks = new Map();
  }

  async get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value, ttlSeconds = 0) {
    const expiresAt = ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }

  async del(key) {
    this.store.delete(key);
    return 1;
  }

  async acquireLock(lockKey, ttlSeconds = 30) {
    const existing = this.locks.get(lockKey);
    if (existing && existing > Date.now()) {
      return false;
    }
    this.locks.set(lockKey, Date.now() + ttlSeconds * 1000);
    return true;
  }

  async releaseLock(lockKey) {
    this.locks.delete(lockKey);
  }
}

let cacheClient = new InMemoryCache();
let usingRedis = false;

if (env.redisUrl) {
  try {
    const redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
    });

    redis.on('error', (err) => {
      logger.warn('Koneksi Redis bermasalah, beralih ke mode in-memory fallback', {
        error: err.message,
      });
    });

    cacheClient = {
      async get(key) {
        return redis.get(key);
      },
      async set(key, value, ttlSeconds = 0) {
        if (ttlSeconds > 0) {
          return redis.set(key, value, 'EX', ttlSeconds);
        }
        return redis.set(key, value);
      },
      async del(key) {
        return redis.del(key);
      },
      async acquireLock(lockKey, ttlSeconds = 30) {
        const res = await redis.set(lockKey, '1', 'EX', ttlSeconds, 'NX');
        return res === 'OK';
      },
      async releaseLock(lockKey) {
        await redis.del(lockKey);
      },
    };
    usingRedis = true;
  } catch (error) {
    logger.warn('Gagal inisialisasi Redis, memakai in-memory fallback', {
      error: error.message,
    });
  }
}

export const cache = cacheClient;
export const isRedisEnabled = () => usingRedis;
