import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// Ensure deterministic test environment before importing app/env modules.
process.env.NODE_ENV = "test";
const testUploadDir = path.join(
  os.tmpdir(),
  `pulseflow-test-uploads-${process.pid}-${Date.now()}`
);
process.env.STORAGE_LOCAL_DIR = testUploadDir;

import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { createApp } from "../src/app.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import {
  getCacheProvider,
  MemoryCacheProvider,
} from "../src/infrastructure/cache/index.js";
import { clearTestEmailOutbox } from "../src/infrastructure/email/email.service.js";
import { domainEventBus } from "../src/modules/automations/events/domain-event-bus.js";

let replSet: MongoMemoryReplSet | null = null;

beforeAll(async () => {
  // Ensure all models and module hooks are registered before syncing indexes.
  createApp();

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });

  await connectDatabase(replSet.getUri());

  // Ensure unique & partial indexes (e.g. TimeEntry active timer, WorkspaceInvitation pending) exist.
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.createIndexes())
  );
}, 60000);

beforeEach(async () => {
  await domainEventBus.flushAll();
  clearTestEmailOutbox();

  const cache = getCacheProvider();
  if (cache instanceof MemoryCacheProvider) {
    cache.clear();
  } else {
    await cache.delByPrefix("");
  }

  if (mongoose.connection.readyState === 1) {
    const collections = mongoose.connection.collections;
    await Promise.all(
      Object.values(collections).map((collection) => collection.deleteMany({}))
    );
  }
});

afterAll(async () => {
  await domainEventBus.flushAll();
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
  await fs.rm(testUploadDir, { recursive: true, force: true }).catch(() => undefined);
}, 60000);
