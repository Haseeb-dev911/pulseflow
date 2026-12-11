import { env } from "../../config/env.js";
import { CloudinaryStorageProvider } from "./cloudinary.storage.js";
import { LocalDiskStorageProvider } from "./local-disk.storage.js";
import type { IStorageProvider } from "./storage.interface.js";

export type {
  IStorageProvider,
  StorageProviderType,
  UploadStorageInput,
  UploadStorageResult,
} from "./storage.interface.js";
export { LocalDiskStorageProvider } from "./local-disk.storage.js";
export { CloudinaryStorageProvider } from "./cloudinary.storage.js";

let storageProvider: IStorageProvider | null = null;

export function getStorageProvider(): IStorageProvider {
  if (storageProvider) {
    return storageProvider;
  }

  if (
    env.STORAGE_PROVIDER === "cloudinary" &&
    env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
  ) {
    storageProvider = new CloudinaryStorageProvider();
    return storageProvider;
  }

  storageProvider = new LocalDiskStorageProvider();
  return storageProvider;
}
