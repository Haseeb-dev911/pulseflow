import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryCacheProvider } from "../../src/infrastructure/cache/memory-cache.provider.js";

describe("MemoryCacheProvider (Unit)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stores and retrieves typed values and deletes single keys", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("pf:ws:w1:statuses", [{ id: "s1", name: "To Do" }], 60);

    const hit = await cache.get<Array<{ id: string; name: string }>>(
      "pf:ws:w1:statuses"
    );
    expect(hit).toEqual([{ id: "s1", name: "To Do" }]);

    await cache.del("pf:ws:w1:statuses");
    expect(await cache.get("pf:ws:w1:statuses")).toBeNull();
  });

  it("expires entries after their TTL elapses", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));

    const cache = new MemoryCacheProvider();
    await cache.set("pf:ws:w1:temp", { ok: true }, 5);

    vi.advanceTimersByTime(4900);
    expect(await cache.get("pf:ws:w1:temp")).toEqual({ ok: true });

    vi.advanceTimersByTime(200);
    expect(await cache.get("pf:ws:w1:temp")).toBeNull();
  });

  it("isolates delByPrefix invalidation across workspace prefixes", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("pf:ws:ws1:statuses", ["s1"]);
    await cache.set("pf:ws:ws1:members", ["m1"]);
    await cache.set("pf:ws:ws2:statuses", ["s2"]);
    await cache.set("pf:ws:ws2:members", ["m2"]);

    await cache.delByPrefix("pf:ws:ws1:");

    expect(await cache.get("pf:ws:ws1:statuses")).toBeNull();
    expect(await cache.get("pf:ws:ws1:members")).toBeNull();
    expect(await cache.get("pf:ws:ws2:statuses")).toEqual(["s2"]);
    expect(await cache.get("pf:ws:ws2:members")).toEqual(["m2"]);
  });

  it("reports healthy ping and clears on disconnect", async () => {
    const cache = new MemoryCacheProvider();
    await cache.set("k", "v");
    expect(await cache.ping()).toBe(true);
    await cache.disconnect();
    expect(await cache.get("k")).toBeNull();
  });
});
