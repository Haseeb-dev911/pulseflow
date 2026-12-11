import { Redis } from "ioredis";
import type { ICacheProvider } from "./cache.interface.js";
import { logger } from "../logging/logger.js";

export class RedisCacheProvider implements ICacheProvider {
  private readonly client: Redis;
  private isAvailable = false;

  constructor(redisUrl: string) {
    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
    });

    this.client.on("ready", () => {
      this.isAvailable = true;
      logger.info("Redis cache connected");
    });

    this.client.on("error", (err: Error) => {
      this.isAvailable = false;
      logger.warn({ err: err.message }, "Redis cache error; operating in degraded mode");
    });

    this.client.on("close", () => {
      this.isAvailable = false;
    });
  }

  async connect(): Promise<boolean> {
    try {
      await this.client.connect();
      this.isAvailable = true;
      return true;
    } catch (err) {
      this.isAvailable = false;
      logger.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Failed to connect to Redis cache"
      );
      return false;
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.isAvailable) return null;
    try {
      const raw = await this.client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        "Redis get failed"
      );
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds = 300): Promise<void> {
    if (!this.isAvailable) return;
    try {
      const payload = JSON.stringify(value);
      if (ttlSeconds > 0) {
        await this.client.set(key, payload, "EX", ttlSeconds);
      } else {
        await this.client.set(key, payload);
      }
    } catch (err) {
      logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        "Redis set failed"
      );
    }
  }

  async del(key: string): Promise<void> {
    if (!this.isAvailable) return;
    try {
      await this.client.del(key);
    } catch (err) {
      logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        "Redis del failed"
      );
    }
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (!this.isAvailable) return;
    try {
      let cursor = "0";
      do {
        const [nextCursor, keys] = await this.client.scan(
          cursor,
          "MATCH",
          `${prefix}*`,
          "COUNT",
          100
        );
        cursor = nextCursor;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== "0");
    } catch (err) {
      logger.warn(
        { prefix, err: err instanceof Error ? err.message : String(err) },
        "Redis delByPrefix failed"
      );
    }
  }

  async ping(): Promise<boolean> {
    try {
      const reply = await this.client.ping();
      this.isAvailable = reply === "PONG";
      return this.isAvailable;
    } catch {
      this.isAvailable = false;
      return false;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    } finally {
      this.isAvailable = false;
    }
  }
}
