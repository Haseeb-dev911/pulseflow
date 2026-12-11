import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type {
  IStorageProvider,
  UploadStorageInput,
  UploadStorageResult,
} from "./storage.interface.js";

function sanitizeSegment(segment: string): string {
  const cleaned = segment.replace(/[^a-zA-Z0-9_-]/g, "");
  if (!cleaned) {
    throw AppError.badRequest("Invalid storage path segment.");
  }
  return cleaned;
}

function sanitizeExtension(ext: string): string {
  const cleaned = ext.toLowerCase().replace(/[^a-z0-9.]/g, "");
  if (!cleaned.startsWith(".") || cleaned.length > 16) {
    return "";
  }
  return cleaned;
}

export class LocalDiskStorageProvider implements IStorageProvider {
  public readonly providerName = "LOCAL" as const;
  private readonly baseDir: string;

  constructor(baseDir = env.STORAGE_LOCAL_DIR) {
    this.baseDir = path.resolve(process.cwd(), baseDir);
  }

  private resolveSafePath(storageKey: string): string {
    const normalizedKey = storageKey.replace(/^[/\\]+/, "");
    const resolved = path.resolve(this.baseDir, normalizedKey);
    const basePrefix = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;

    if (!resolved.startsWith(basePrefix)) {
      throw AppError.badRequest("Invalid storage key path.");
    }
    return resolved;
  }

  async upload(input: UploadStorageInput): Promise<UploadStorageResult> {
    const safeWorkspaceId = sanitizeSegment(input.workspaceId);
    const safeExt = sanitizeExtension(input.extension);
    const fileName = `${crypto.randomUUID()}${safeExt}`;
    const storageKey = `${safeWorkspaceId}/${fileName}`;
    const targetPath = this.resolveSafePath(storageKey);

    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, input.buffer);

    return {
      storageKey,
      provider: this.providerName,
    };
  }

  async getStream(storageKey: string): Promise<NodeJS.ReadableStream> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      const stat = await fsp.stat(targetPath);
      if (!stat.isFile()) {
        throw AppError.notFound("Attachment file not found.");
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw AppError.notFound("Attachment file not found.");
    }
    return fs.createReadStream(targetPath);
  }

  async delete(storageKey: string): Promise<void> {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fsp.unlink(targetPath);
    } catch (err) {
      const nodeErr = err as NodeJS.ErrnoException;
      if (nodeErr.code !== "ENOENT") {
        throw err;
      }
    }
  }
}
