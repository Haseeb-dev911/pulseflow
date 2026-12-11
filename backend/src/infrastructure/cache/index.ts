import { env } from "../../config/env.js";
import type { ICacheProvider } from "./cache.interface.js";
import { MemoryCacheProvider } from "./memory-cache.provider.js";
import { RedisCacheProvider } from "./redis-cache.provider.js";

export type { ICacheProvider } from "./cache.interface.js";
export { MemoryCacheProvider } from "./memory-cache.provider.js";
export { RedisCacheProvider } from "./redis-cache.provider.js";

let cacheProvider: ICacheProvider | null = null;

export async function initCache(): Promise<ICacheProvider> {
  if (cacheProvider) {
    return cacheProvider;
  }

  if (env.REDIS_URL) {
    const redisProvider = new RedisCacheProvider(env.REDIS_URL);
    const connected = await redisProvider.connect();
    if (connected) {
      cacheProvider = redisProvider;
      return cacheProvider;
    }
    await redisProvider.disconnect();
  }

  cacheProvider = new MemoryCacheProvider();
  return cacheProvider;
}

export function getCacheProvider(): ICacheProvider {
  if (!cacheProvider) {
    cacheProvider = new MemoryCacheProvider();
  }
  return cacheProvider;
}

export async function disconnectCache(): Promise<void> {
  if (cacheProvider) {
    await cacheProvider.disconnect();
    cacheProvider = null;
  }
}

export function workspaceCacheKey(workspaceId: string, resource: string): string {
  return `pf:ws:${workspaceId}:${resource}`;
}

export function userWorkspaceCacheKey(
  workspaceId: string,
  userId: string,
  resource: string
): string {
  return `pf:ws:${workspaceId}:u:${userId}:${resource}`;
}

export async function invalidateWorkspaceCache(workspaceId: string): Promise<void> {
  const cache = getCacheProvider();
  await cache.delByPrefix(`pf:ws:${workspaceId}:`);
}
