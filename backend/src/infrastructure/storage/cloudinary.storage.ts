import crypto from "node:crypto";
import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import type {
  IStorageProvider,
  UploadStorageInput,
  UploadStorageResult,
} from "./storage.interface.js";

export class CloudinaryStorageProvider implements IStorageProvider {
  public readonly providerName = "CLOUDINARY" as const;

  constructor() {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  async upload(input: UploadStorageInput): Promise<UploadStorageResult> {
    const publicId = `pulseflow/${input.workspaceId}/${crypto.randomUUID()}`;
    const isImage = input.mimeType.startsWith("image/");
    const resourceType = isImage ? "image" : "raw";

    const result = await new Promise<{ public_id: string; resource_type: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: publicId,
            resource_type: resourceType,
            type: "authenticated",
            overwrite: false,
          },
          (error, uploadResult) => {
            if (error || !uploadResult) {
              reject(error ?? new Error("Cloudinary upload failed."));
              return;
            }
            resolve({
              public_id: uploadResult.public_id,
              resource_type: uploadResult.resource_type,
            });
          }
        );
        stream.end(input.buffer);
      }
    );

    return {
      storageKey: `${result.resource_type}:${result.public_id}`,
      provider: this.providerName,
    };
  }

  async getStream(storageKey: string): Promise<NodeJS.ReadableStream> {
    const colonIdx = storageKey.indexOf(":");
    const resourceType =
      colonIdx > 0 ? storageKey.slice(0, colonIdx) : "raw";
    const publicId =
      colonIdx > 0 ? storageKey.slice(colonIdx + 1) : storageKey;

    const signedUrl = cloudinary.url(publicId, {
      resource_type: resourceType,
      type: "authenticated",
      sign_url: true,
      secure: true,
    });

    const response = await fetch(signedUrl);
    if (!response.ok || !response.body) {
      throw AppError.notFound("Attachment file not found in storage.");
    }

    return Readable.fromWeb(response.body as unknown as NodeWebReadableStream);
  }

  async delete(storageKey: string): Promise<void> {
    const colonIdx = storageKey.indexOf(":");
    const resourceType =
      colonIdx > 0 ? storageKey.slice(0, colonIdx) : "raw";
    const publicId =
      colonIdx > 0 ? storageKey.slice(colonIdx + 1) : storageKey;

    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: "authenticated",
    });
  }
}
